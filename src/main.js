const { Telegraf } = require('telegraf');
const { config } = require('./config');
const { dataService } = require('./services/data');
const { startHandler, modeHandler, linkHandler, inlineQueryHandler } = require('./handlers/general');
const {
  settingsHandler,
  closeSettingsHandler,
  formatSettingsHandler,
  authorSettingsHandler,
  toggleTextHandler,
  toggleHashtagsHandler,
  toggleSourceLinkHandler,
} = require('./handlers/settings');
const { ProfileType } = require('./types/enums');

const bot = new Telegraf(config.TELEGRAM_BOT_TOKEN);

const SPECIAL_GROUP_ID = parseInt(config.SPECIAL_GROUP_ID, 10);
const ADMIN_ID = parseInt(config.ADMIN_ID, 10);

// Middleware to attach user data and check for group membership
bot.use(async (ctx, next) => {
  // For any update with a `from` field, get or create the user.
  if (ctx.from) {
    const user = await dataService.getOrCreateUser(ctx.from);
    ctx.state.user = user;
  }

  // Membership check should only apply to private chats and inline queries.
  const isPrivateChat = ctx.chat?.type === 'private';
  const isInlineQuery = !!ctx.inlineQuery;

  if (!isPrivateChat && !isInlineQuery) {
    return next();
  }

  // Allow the /start command to always go through in a private chat.
  if (isPrivateChat && ctx.message?.text === '/start') {
    return next();
  }

  if (!ctx.from) {
      // Should not happen for private chats or inline queries, but as a safeguard.
      return next();
  }

  // If the user is the admin, bypass the group check.
  if (ctx.from.id === ADMIN_ID) {
    return next();
  }

  // Perform the membership check.
  try {
    const chatMember = await ctx.telegram.getChatMember(SPECIAL_GROUP_ID, ctx.from.id);
    const validStatuses = ['member', 'administrator', 'creator'];
    if (validStatuses.includes(chatMember.status)) {
      // User is a member, continue to the next middleware/handler.
      return next();
    }
  } catch (error) {
    console.error(`Error checking chat member status for user ${ctx.from.id} in group ${SPECIAL_GROUP_ID}:`, error.description);
    // Let's inform the user that something went wrong with the check.
    if (!isInlineQuery) {
      await ctx.reply('Не удалось проверить ваше членство в группе. Убедитесь, что бот является администратором в группе.');
    }
    return; // Block on error
  }

  // If we reach this point, the user is not a member.
  const subscriptionMessage = 'Для доступа к боту необходимо оформить подписку на Boosty и вступить в закрытый чат. Ссылка на Boosty: [ваша ссылка]';

  if (isInlineQuery) {
    // For inline queries, answer with a button.
    return ctx.answerInlineQuery([], {
      button: { text: 'Требуется подписка', web_app: { url: 'https://boosty.to/' } }, // Placeholder URL
      switch_pm_text: 'Нажмите, чтобы активировать подписку',
      switch_pm_parameter: 'subscribe',
    });
  } else {
    // For private messages, reply with text.
    await ctx.reply(subscriptionMessage);
  }
  // And we stop processing further.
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
bot.action('settings_main', settingsHandler);
bot.action('settings_close', closeSettingsHandler);
bot.action('settings_format_channel', formatSettingsHandler);
bot.action('settings_author_channel', authorSettingsHandler);
bot.action('toggle_text', toggleTextHandler);
bot.action('toggle_hashtags', toggleHashtagsHandler);
bot.action('toggle_source_link', toggleSourceLinkHandler);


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