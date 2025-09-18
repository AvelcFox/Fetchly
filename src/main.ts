import { Telegraf } from 'telegraf';
import { config } from './config';
import { MyContext } from './types/context';
import { getOrCreateUser } from './services/db';
import { startHandler, modeHandler, linkHandler, inlineQueryHandler } from './handlers/general';
import { settingsHandler, closeSettingsHandler, setChannelHandler } from './handlers/settings';
import { updatePublishSettings } from './services/db';
import { ProfileType } from '@prisma/client';
import { message } from 'telegraf/filters';

const bot = new Telegraf<MyContext>(config.TELEGRAM_BOT_TOKEN);

// Middleware to attach user data to context for almost every update.
bot.use(async (ctx, next) => {
  if (ctx.from) {
    const user = await getOrCreateUser(ctx.from);
    ctx.state.user = user;
  }
  return next();
});

console.log('Bot instance created. Launching...');

// Register handlers
bot.command('start', startHandler);
bot.command('mode', modeHandler);
bot.command('settings', settingsHandler);

// Listen for any message that contains text (and might have a URL)
bot.on('text', linkHandler);

// Handle inline queries
bot.on('inline_query', inlineQueryHandler);

// Register action handlers for settings menu
bot.action('settings_close', closeSettingsHandler);
bot.action('settings_set_channel', setChannelHandler);

// Handler for when user forwards a message from a channel to set it as destination
bot.on(message('forward_from_chat'), async (ctx) => {
  if (!ctx.state.user) return;

  const chat = ctx.message.forward_from_chat;
  if (chat.type === 'channel') {
    const userId = ctx.state.user.id;
    const channelId = chat.id.toString();

    try {
      await dataService.updatePublishSettings(userId, ProfileType.CHANNEL, {
        destinationChannelId: channelId,
      });
      await ctx.reply(`✅ Отлично! Канал "${chat.title}" (${channelId}) успешно сохранен как ваш канал для публикации.`);
    } catch (error) {
      console.error(`[ForwardHandler] Error updating channel for user ${userId}:`, error);
      await ctx.reply('❌ Произошла ошибка при сохранении канала.');
    }
  }
});

bot.launch(() => {
  console.log('Bot started successfully');
});

// Enable graceful stop
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
