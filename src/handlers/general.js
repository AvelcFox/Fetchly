const { dataService } = require('../services/data');
const { OperatingMode, ProfileType } = require('../types/enums');
const { message } = require('telegraf/filters');
const { downloadContent } = require('../services/downloader');
const { isSubscriptionActive } = require('../services/subscription');
const { addToQueue } = require('../services/queue');
const { getHashtags } = require('../services/gemini');
const { translateText } = require('../services/translator');
const fetch = require('node-fetch');

const startHandler = async (ctx) => {
  if (!ctx.state.user) return;
  const user = ctx.state.user;
  const welcomeMessage =
    `Привет, <b>${user.firstName}</b>!\n\n` +
    'Я бот для сбора и обработки постов из социальных сетей.\n\n' +
    'Отправьте мне ссылку на пост из Reddit, X.com или Fur Affinity, и я обработаю ее ' +
    'в соответствии с вашими настройками.\n\n' +
    'Используйте /settings, чтобы настроить меня, и /mode, чтобы ' +
    'изменить режим работы.';
  await ctx.replyWithHTML(welcomeMessage);
};

const modeHandler = async (ctx) => {
  if (!ctx.state.user) return;
  const user = ctx.state.user;
  const newMode = user.currentMode === OperatingMode.CHANNEL ? OperatingMode.REPLY : OperatingMode.CHANNEL;
  await dataService.updateUserMode(user.id, newMode);
  const modeDescription =
    newMode === OperatingMode.CHANNEL
      ? 'Публикация в канал: бот будет создавать посты в вашем канале.'
      : 'Ответ в чат: бот будет присылать медиа прямо сюда.';
  await ctx.reply(`✅ Режим изменен.\n\nТекущий режим: <b>${modeDescription}</b>`, {
    parse_mode: 'HTML',
  });
};

const downloadToBuffer = async (url) => {
    try {
        const response = await fetch(url);
        if (!response.ok) {
            console.error(`Failed to download media from ${url}. Status: ${response.status}`);
            return null;
        }
        return await response.buffer();
    } catch (error) {
        console.error(`Error downloading media from ${url}:`, error);
        return null;
    }
};

const linkHandler = async (ctx) => {
  if (!ctx.has(message('text')) || !ctx.state.user) return;
  const urlEntity = ctx.message.entities?.find((e) => e.type === 'url');
  if (!urlEntity) return;

  const url = ctx.message.text.substring(
    urlEntity.offset,
    urlEntity.offset + urlEntity.length,
  );
  const user = ctx.state.user;

  // Add the processing task to the queue
  addToQueue(async () => {
    try {
      await processLink(ctx, user, url);
    } catch (error) {
      console.error(`[Queue] Error processing link ${url}:`, error);
      // We don't notify the user here to avoid spamming in case of multiple failures.
      // Failures are logged for the admin to review.
    }
  });

  await ctx.reply('✅ Ссылка добавлена в очередь на обработку.');
};

const sendTelegramRequest = async (request) => {
  try {
    return await request();
  } catch (error) {
    if (error.response && error.response.error_code === 429) {
      const retryAfter = error.response.parameters.retry_after;
      if (retryAfter) {
        console.warn(`[Telegram] Rate limited. Retrying after ${retryAfter} seconds.`);
        await new Promise(resolve => setTimeout(resolve, retryAfter * 1000));
        return await sendTelegramRequest(request); // Retry the request
      }
    }
    // For other errors, or if retry_after is not provided, re-throw.
    throw error;
  }
};

const processLink = async (ctx, user, url) => {
  const content = await downloadContent(url);
  if (!content || (!content.text && content.media.length === 0)) {
    // No need to reply here as the user already got a confirmation.
    // We log it for debugging purposes.
    console.warn(`[LinkProcessor] No content found for URL: ${url}`);
    return;
  }

  // Common logic for caption generation
  const publishSettings = user.publishSettings.find((p) => p.profileType === (user.currentMode === OperatingMode.REPLY ? ProfileType.INLINE : ProfileType.CHANNEL));
  const textToProcess = publishSettings?.translateToRussian ? await translateText(content.text) : content.text;
  let caption = '';
  if (publishSettings?.includeText && textToProcess) {
      caption += textToProcess;
  }
  if (publishSettings?.includeHashtags) {
      const hashtags = await getHashtags(textToProcess);
      if (hashtags.length > 0) {
          caption += `\n\n${hashtags.join(' ')}`;
      }
  }
  if (publishSettings?.includeSourceLink) {
      caption += `\n\n<a href="${url}">Post</a>`;
  }

  // --- Handle CHANNEL mode ---
  if (user.currentMode === OperatingMode.CHANNEL) {
    if (!publishSettings || !publishSettings.destinationChannelId) {
      console.error(`[LinkProcessor] Destination channel not configured for user ${user.id}`);
      return;
    }

    let sentMessage;
    if (content.media.length > 1) {
        const mediaGroup = await Promise.all(content.media.map(async (m, i) => {
            const buffer = await downloadToBuffer(m.url);
            return buffer ? { type: m.type, media: { source: buffer }, caption: i === 0 ? caption.trim() : undefined, parse_mode: 'HTML' } : null;
        }));
        const validMedia = mediaGroup.filter(Boolean);
        if (validMedia.length > 0) {
            sentMessage = (await sendTelegramRequest(() => ctx.telegram.sendMediaGroup(publishSettings.destinationChannelId, validMedia)))[0];
        }
    } else if (content.media.length === 1) {
        const mediaItem = content.media[0];
        const buffer = await downloadToBuffer(mediaItem.url);
        if (buffer) {
            if (mediaItem.type === 'photo') {
                sentMessage = await sendTelegramRequest(() => ctx.telegram.sendPhoto(publishSettings.destinationChannelId, { source: buffer }, { caption: caption.trim(), parse_mode: 'HTML' }));
            } else {
                sentMessage = await sendTelegramRequest(() => ctx.telegram.sendVideo(publishSettings.destinationChannelId, { source: buffer }, { caption: caption.trim(), parse_mode: 'HTML' }));
            }
        }
    } else {
        sentMessage = await sendTelegramRequest(() => ctx.telegram.sendMessage(publishSettings.destinationChannelId, caption.trim(), { parse_mode: 'HTML' }));
    }

    if (sentMessage && publishSettings.postUncompressedInComments && content.media.length > 0) {
        for (const mediaItem of content.media) {
            await sendTelegramRequest(() => ctx.telegram.sendDocument(publishSettings.destinationChannelId, { url: mediaItem.url, filename: mediaItem.url.split('/').pop() }, { reply_parameters: { message_id: sentMessage.message_id } }));
        }
    }
  } else { // --- Handle REPLY mode ---
    if (content.media.length > 0) {
      for (const mediaItem of content.media) {
        const buffer = await downloadToBuffer(mediaItem.url);
        if (buffer) {
          if (mediaItem.type === 'photo') await ctx.replyWithPhoto({ source: buffer });
          else if (mediaItem.type === 'video') await ctx.replyWithVideo({ source: buffer });
        }
      }
    }
    if (caption) await ctx.reply(caption, { parse_mode: 'HTML' });
  }
};

const inlineQueryHandler = async (ctx) => {
  const query = ctx.inlineQuery?.query;
  if (!query || query.length < 5) return ctx.answerInlineQuery([]);

  if (!ctx.from) return ctx.answerInlineQuery([]);
  const user = ctx.state.user;
  if (!user) return ctx.answerInlineQuery([]);

  const content = await downloadContent(query);
  if (!content || (!content.text && content.media.length === 0)) return ctx.answerInlineQuery([]);

  const inlineSettings = user.publishSettings.find((p) => p.profileType === ProfileType.INLINE);
  if (!inlineSettings) return ctx.answerInlineQuery([]);

  const textToProcess = inlineSettings.translateToRussian ? await translateText(content.text) : content.text;
  let caption = '';
  if (inlineSettings.includeText && textToProcess) {
      caption += textToProcess;
  }
  if (inlineSettings.includeHashtags) {
      const hashtags = await getHashtags(textToProcess);
      if (hashtags.length > 0) caption += `\n\n${hashtags.join(' ')}`;
  }
  if (inlineSettings.includeSourceLink) {
      caption += `\n\n<a href="${query}">Post</a>`;
  }

  const results = content.media.map((mediaItem, index) => {
    const id = `${Date.now()}-${index}`;
    if (mediaItem.type === 'photo') {
      return { type: 'photo', id, photo_url: mediaItem.url, thumbnail_url: mediaItem.url, caption: caption.trim(), parse_mode: 'HTML' };
    }
    return null;
  }).filter(Boolean);

  if (results.length === 0 && textToProcess) {
    return ctx.answerInlineQuery([{ type: 'article', id: 'text', title: 'Отправить как текст', input_message_content: { message_text: caption.trim(), parse_mode: 'HTML' } }]);
  }

  return ctx.answerInlineQuery(results);
};

module.exports = {
    startHandler,
    modeHandler,
    linkHandler,
    inlineQueryHandler
};