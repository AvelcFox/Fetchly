const { dataService } = require('../services/data');
const { OperatingMode, ProfileType } = require('../types/enums');
const { message } = require('telegraf/filters');
const { downloadContent } = require('../services/downloader');
const { isSubscriptionActive } = require('../services/subscription');
const { getHashtags } = require('../services/gemini');
const { translateText } = require('../services/translator');

const startHandler = async (ctx) => {
  if (!ctx.state.user) return;
  const user = ctx.state.user;
  const welcomeMessage =
    `Привет, <b>${user.firstName}</b>!\n\n` +
    'Я бот для сбора и обработки постов из социальных сетей.\n\n' +
    'Отправьте мне ссылку на пост из Reddit или Twitter, и я обработаю ее ' +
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

const linkHandler = async (ctx) => {
  if (!ctx.has(message('text')) || !ctx.state.user) return;
  const urlEntity = ctx.message.entities?.find(e => e.type === 'url');
  if (!urlEntity) return;
  const url = ctx.message.text.substring(urlEntity.offset, urlEntity.offset + urlEntity.length);
  const user = ctx.state.user;
  await ctx.reply('Получил ссылку, начинаю обработку...');

  if (user.currentMode === OperatingMode.REPLY) {
    const content = await downloadContent(url);
    if (!content || content.media.length === 0) {
      return ctx.reply('Не удалось скачать медиа из этой ссылки.');
    }
    await ctx.reply('Вот медиа из поста:');
    for (const mediaItem of content.media) {
      if (mediaItem.type === 'photo') await ctx.replyWithPhoto(mediaItem.url);
      else if (mediaItem.type === 'video') await ctx.replyWithVideo(mediaItem.url);
    }
  } else {
    // --- Handle CHANNEL mode ---
    const publishSettings = user.publishSettings.find((p) => p.profileType === 'CHANNEL');
    if (!publishSettings || !publishSettings.destinationChannelId) {
      return ctx.reply('Канал для публикации не настроен. Пожалуйста, используйте /settings, чтобы указать его.');
    }
    const content = await downloadContent(url);
    if (!content || content.media.length === 0) {
      return ctx.reply('Не удалось скачать контент из этой ссылки.');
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
        const mediaGroup = content.media.map((m, i) => ({
          type: m.type,
          media: m.url,
          caption: i === 0 ? caption.trim() : undefined,
          parse_mode: 'HTML',
        }));
        const sentMessages = await ctx.telegram.sendMediaGroup(publishSettings.destinationChannelId, mediaGroup);
        sentMessage = sentMessages[0];
      } else {
        const mediaItem = content.media[0];
        if (mediaItem.type === 'photo') {
          sentMessage = await ctx.telegram.sendPhoto(publishSettings.destinationChannelId, mediaItem.url, { caption: caption.trim(), parse_mode: 'HTML' });
        } else {
          sentMessage = await ctx.telegram.sendVideo(publishSettings.destinationChannelId, mediaItem.url, { caption: caption.trim(), parse_mode: 'HTML' });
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
    // This can happen if the middleware hasn't run for an inline query from a user who hasn't interacted with the bot before.
    // We can't get their settings, so we can't proceed.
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
}