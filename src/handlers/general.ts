import { MyContext } from '../types/context';
import { updateUserMode } from '../services/db';
import { OperatingMode, ProfileType } from '@prisma/client';
import { message } from 'telegraf/filters';
import { downloadContent } from '../services/downloader';
import { isSubscriptionActive } from '../services/subscription';
import { getHashtags } from '../services/gemini';

export const startHandler = async (ctx: MyContext) => {
  // The user object is now guaranteed to be in ctx.state by our middleware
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

export const modeHandler = async (ctx: MyContext) => {
  const user = ctx.state.user;
  const currentMode = user.currentMode;

  const newMode = currentMode === OperatingMode.CHANNEL ? OperatingMode.REPLY : OperatingMode.CHANNEL;

  await updateUserMode(user.id, newMode);

  const modeDescription =
    newMode === OperatingMode.CHANNEL
      ? 'Публикация в канал: бот будет создавать посты в вашем канале.'
      : 'Ответ в чат: бот будет присылать медиа прямо сюда.';

  await ctx.reply(`✅ Режим изменен.\n\nТекущий режим: <b>${modeDescription}</b>`, {
    parse_mode: 'HTML',
  });
};

export const linkHandler = async (ctx: MyContext) => {
  // This handler is triggered for messages with URLs.
  // We need to extract the URL from the message text or entities.
  if (!ctx.has(message('text'))) return;

  const urlEntity = ctx.message.entities?.find(e => e.type === 'url');
  if (!urlEntity) return;

  const url = ctx.message.text.substring(urlEntity.offset, urlEntity.offset + urlEntity.length);

  const user = ctx.state.user;

  await ctx.reply('Получил ссылку, начинаю обработку...');

  // --- Handle based on current mode ---
  if (user.currentMode === OperatingMode.REPLY) {
    const content = await downloadContent(url);
    if (!content || content.media.length === 0) {
      return ctx.reply('Не удалось скачать медиа из этой ссылки.');
    }

    await ctx.reply('Вот медиа из поста:');
    for (const mediaItem of content.media) {
      if (mediaItem.type === 'photo') {
        await ctx.replyWithPhoto(mediaItem.url);
      } else if (mediaItem.type === 'video') {
        await ctx.replyWithVideo(mediaItem.url);
      }
    }
  } else {
    // --- Handle CHANNEL mode ---
    const { getHashtags } = await import('../services/gemini');
    const publishSettings = user.publishSettings.find(p => p.profileType === 'CHANNEL');

    if (!publishSettings || !publishSettings.destinationChannelId) {
      return ctx.reply('Канал для публикации не настроен. Пожалуйста, используйте /settings, чтобы указать его.');
    }

    const content = await downloadContent(url);
    if (!content) {
      return ctx.reply('Не удалось скачать контент из этой ссылки.');
    }

    // For now, let's just handle a single photo
    if (content.media.length === 0 || content.media[0].type !== 'photo') {
        return ctx.reply('На данный момент поддерживается только обработка постов с одним фото.');
    }

    const hashtags = await getHashtags(content.text);

    let caption = '';
    if (publishSettings.outputFormat !== 'MEDIA_ONLY' && content.text) {
        caption += content.text;
    }
    caption += '\n\n' + hashtags.join(' ');

    try {
        await ctx.telegram.sendPhoto(
            publishSettings.destinationChannelId,
            content.media[0].url,
            { caption: caption.trim(), parse_mode: 'HTML' }
        );
        await ctx.reply('✅ Пост успешно опубликован в вашем канале.');
    } catch (error) {
        console.error('[LinkHandler] Error posting to channel:', error);
        await ctx.reply('❌ Произошла ошибка при публикации в канал. Убедитесь, что бот добавлен в канал как администратор с правами на отправку сообщений.');
    }
  }
};

export const inlineQueryHandler = async (ctx: MyContext) => {
  const query = ctx.inlineQuery?.query;
  if (!query) {
    // If query is empty, do nothing
    return ctx.answerInlineQuery([]);
  }

  const userId = ctx.from.id;
  const subscribed = await isSubscriptionActive(userId);
  if (!subscribed) {
    return ctx.answerInlineQuery([], {
      button: { text: 'Подписка не активна', url: 'https://telegraf.js.org' }, // TODO: Add real subscription link
    });
  }

  // Assume the query is a URL
  const url = query;
  const content = await downloadContent(url);
  if (!content || content.media.length === 0) {
    return ctx.answerInlineQuery([]);
  }

  // Get user's inline settings
  const user = ctx.state.user; // Middleware should have run
  const inlineSettings = user.publishSettings.find(p => p.profileType === ProfileType.INLINE);
  if (!inlineSettings) {
    // This should not happen if getOrCreateUser works correctly
    return ctx.answerInlineQuery([]);
  }

  const hashtags = await getHashtags(content.text);
  let caption = '';
  if (inlineSettings.outputFormat !== 'MEDIA_ONLY' && content.text) {
      caption += content.text;
  }
  caption += '\n\n' + hashtags.join(' ');

  const results = content.media.map((mediaItem, index) => {
    const id = `${Date.now()}-${index}`;
    if (mediaItem.type === 'photo') {
      return {
        type: 'photo',
        id,
        photo_url: mediaItem.url,
        thumbnail_url: mediaItem.url,
        caption: caption.trim(),
        parse_mode: 'HTML' as const,
      };
    }
    // TODO: Add video support
    return null;
  }).filter(Boolean);

  // @ts-ignore
  return ctx.answerInlineQuery(results);
};
