const { dataService } = require('../services/data');
const { OperatingMode, ProfileType } = require('../types/enums');
const { message } = require('telegraf/filters');
const { downloadContent } = require('../services/downloader');
const { isSubscriptionActive } = require('../services/subscription');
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
  const urlEntity = ctx.message.entities?.find(e => e.type === 'url');
  if (!urlEntity) return;
  const url = ctx.message.text.substring(urlEntity.offset, urlEntity.offset + urlEntity.length);
  const user = ctx.state.user;
  await ctx.reply('Получил ссылку, начинаю обработку...');

  const content = await downloadContent(url);
  if (!content || content.media.length === 0) {
    return ctx.reply('Не удалось скачать медиа из этой ссылки.');
  }

  if (user.currentMode === OperatingMode.REPLY) {
    await ctx.reply('Вот медиа из поста:');
    for (const mediaItem of content.media) {
      const buffer = await downloadToBuffer(mediaItem.url);
      if (buffer) {
        if (mediaItem.type === 'photo') {
          await ctx.replyWithPhoto({ source: buffer });
        } else if (mediaItem.type === 'video') {
          await ctx.replyWithVideo({ source: buffer });
        }
      } else {
        await ctx.reply(`Не удалось загрузить медиа: ${mediaItem.url}`);
      }
    }
  } else {
    // --- Handle CHANNEL mode ---
    const publishSettings = user.publishSettings.find((p) => p.profileType === 'CHANNEL');
    if (!publishSettings || !publishSettings.destinationChannelId) {
      return ctx.reply('Канал для публикации не настроен. Пожалуйста, используйте /settings, чтобы указать его.');
    }

    const textToProcess = publishSettings.translateToRussian ? await translateText(content.text) : content.text;

    let caption = '';
    if (publishSettings.includeText && textToProcess) {
        caption += textToProcess;
    }

    if (publishSettings.includeHashtags) {
        const hashtags = await getHashtags(textToProcess);
        if (hashtags.length > 0) {
            caption += `\n\n${hashtags.join(' ')}`;
        }
    }

    if (publishSettings.includeSourceLink) {
        caption += `\n\n<a href="${url}">Post</a>`;
    }

    try {
      let sentMessage;
      if (content.media.length > 1) {
        const mediaGroupPromises = content.media.map(async (m, i) => {
            const buffer = await downloadToBuffer(m.url);
            if (!buffer) return null;
            return {
                type: m.type,
                media: { source: buffer },
                caption: i === 0 ? caption.trim() : undefined,
                parse_mode: 'HTML',
            };
        });
        const mediaGroup = (await Promise.all(mediaGroupPromises)).filter(Boolean);

        if (mediaGroup.length > 0) {
            const sentMessages = await ctx.telegram.sendMediaGroup(publishSettings.destinationChannelId, mediaGroup);
            sentMessage = sentMessages[0];
        } else {
            return ctx.reply('Не удалось загрузить медиа для публикации.');
        }
      } else {
        const mediaItem = content.media[0];
        const buffer = await downloadToBuffer(mediaItem.url);
        if (!buffer) {
            return ctx.reply(`Не удалось загрузить медиа: ${mediaItem.url}`);
        }
        if (mediaItem.type === 'photo') {
          sentMessage = await ctx.telegram.sendPhoto(publishSettings.destinationChannelId, { source: buffer }, { caption: caption.trim(), parse_mode: 'HTML' });
        } else {
          sentMessage = await ctx.telegram.sendVideo(publishSettings.destinationChannelId, { source: buffer }, { caption: caption.trim(), parse_mode: 'HTML' });
        }
      }
      await ctx.reply('✅ Пост успешно опубликован в вашем канале.');

      if (publishSettings.postUncompressedInComments) {
        await ctx.reply('Отправляю несжатые версии в комментарии...');
        for (const mediaItem of content.media) {
            await ctx.telegram.sendDocument(publishSettings.destinationChannelId, mediaItem.url, {
                reply_parameters: { message_id: sentMessage.message_id },
            });
        }
        await ctx.reply('✅ Несжатые версии отправлены.');
      }
    } catch (error) {
      console.error('[LinkHandler] Error posting to channel:', error);
      await ctx.reply('❌ Произошла ошибка при публикации в канал. Убедитесь, что бот добавлен в канал как администратор с правами на отправку сообщений.');
    }
  }
};

const inlineQueryHandler = async (ctx) => {
  const query = ctx.inlineQuery?.query;
  if (!query) return ctx.answerInlineQuery([]);

  if (!ctx.from) return ctx.answerInlineQuery([]);
  const userId = ctx.from.id;

  if (!ctx.state.user) {
    return ctx.answerInlineQuery([]);
  }

  const subscribed = await isSubscriptionActive(userId);
  if (!subscribed) {
    return ctx.answerInlineQuery([], {
      button: { text: 'Подписка не активна', web_app: { url: 'https://telegraf.js.org' } },
    });
  }

  const url = query;
  const content = await downloadContent(url);
  if (!content || content.media.length === 0) return ctx.answerInlineQuery([]);

  const user = ctx.state.user;
  const inlineSettings = user.publishSettings.find((p) => p.profileType === ProfileType.INLINE);
  if (!inlineSettings) return ctx.answerInlineQuery([]);

  const textToProcess = inlineSettings.translateToRussian ? await translateText(content.text) : content.text;

  let caption = '';
  if (inlineSettings.includeText && textToProcess) {
      caption += textToProcess;
  }

  if (inlineSettings.includeHashtags) {
      const hashtags = await getHashtags(textToProcess);
      if (hashtags.length > 0) {
          caption += `\n\n${hashtags.join(' ')}`;
      }
  }

  if (inlineSettings.includeSourceLink) {
      caption += `\n\n<a href="${url}">Post</a>`;
  }

  const results = content.media.map((mediaItem, index) => {
    const id = `${Date.now()}-${index}`;
    if (mediaItem.type === 'photo') {
      return {
        type: 'photo', id, photo_url: mediaItem.url, thumbnail_url: mediaItem.url,
        caption: caption.trim(), parse_mode: 'HTML',
      };
    }
    return null;
  }).filter(Boolean);

  return ctx.answerInlineQuery(results);
};

module.exports = {
    startHandler,
    modeHandler,
    linkHandler,
    inlineQueryHandler
};