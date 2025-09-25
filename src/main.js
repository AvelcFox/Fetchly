const { Telegraf } = require('telegraf');
const { config } = require('./config');
const { dataService } = require('./services/data');
const { startHandler, modeHandler, linkHandler, inlineQueryHandler } = require('./handlers/general');
const { settingsHandler, closeSettingsHandler } = require('./handlers/settings');
const { ProfileType } = require('./types/enums');

const bot = new Telegraf(config.TELEGRAM_BOT_TOKEN);

const SPECIAL_GROUP_ID = -1001234567890; // ЗАГЛУШКА

// Middleware to attach user data to context for almost every update.
bot.use(async (ctx, next) => {
  if (ctx.from) {
    const user = await dataService.getOrCreateUser(ctx.from);
    ctx.state.user = user;
  }
  return next();
});

// Middleware to check for group membership
bot.use(async (ctx, next) => {
    if (ctx.from) {
        try {
            const chatMember = await ctx.telegram.getChatMember(SPECIAL_GROUP_ID, ctx.from.id);
            if (['member', 'administrator', 'creator'].includes(chatMember.status)) {
                return next();
            }
        } catch (error) {
            console.error(`Error checking chat member status for user ${ctx.from.id} in group ${SPECIAL_GROUP_ID}:`, error);
        }
    }
    // Если пользователь не в группе или произошла ошибка
    ctx.reply('Для доступа к боту необходимо оформить подписку на Boosty и вступить в закрытый чат. Ссылка на Boosty: [ваша ссылка]');
    return;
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

// Handler for when the bot's chat member status changes (e.g., added to a channel)
bot.on('my_chat_member', async (ctx) => {
  const { chat, from, new_chat_member } = ctx.myChatMember;

  // Check if the bot was added to a channel as an administrator
  if (chat.type === 'channel' && ['administrator', 'member'].includes(new_chat_member.status)) {
    const userId = from.id;
    const channelId = chat.id.toString();
    const channelTitle = chat.title;

    try {
      // Ensure the user who added the bot exists in our system
      await dataService.getOrCreateUser(from);

      // Update the user's publish settings with the new channel ID
      await dataService.updatePublishSettings(userId, ProfileType.CHANNEL, {
        destinationChannelId: channelId,
      });

      console.log(`[MyChatMemberHandler] User ${userId} added bot to channel ${channelId} (${channelTitle}). Settings updated.`);

      // Optionally, send a confirmation message to the user who added the bot
      // Note: This requires the user to have started a chat with the bot previously.
      await bot.telegram.sendMessage(userId, `✅ Бот успешно добавлен в канал "${channelTitle}". Теперь он настроен для публикации в этот канал.`);

    } catch (error) {
      console.error(`[MyChatMemberHandler] Error updating settings for user ${userId} and channel ${channelId}:`, error);
      // We might want to inform the user about the error, if possible.
      try {
        await bot.telegram.sendMessage(userId, `❌ Произошла ошибка при настройке канала "${channelTitle}". Пожалуйста, попробуйте снова или обратитесь в поддержку.`);
      } catch (e) {
        console.error(`[MyChatMemberHandler] Could not send error message to user ${userId}:`, e);
      }
    }
  }
});

// The old forwarded message handler is now removed.

bot.launch(() => {
  console.log('Bot started successfully');
});

// Enable graceful stop
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));