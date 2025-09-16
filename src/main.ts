import { Telegraf } from 'telegraf';
import { config } from './config';
import { MyContext } from './types/context';
import { getOrCreateUser } from './services/db';
import { startHandler, modeHandler, linkHandler, inlineQueryHandler } from './handlers/general';
import { message } from 'telegraf/filters';

const bot = new Telegraf<MyContext>(config.TELEGRAM_BOT_TOKEN);

// Middleware to attach user data to context for almost every update.
bot.use(async (ctx, next) => {
  // We don't want to process channel posts as user updates.
  if (ctx.from) {
    const user = await getOrCreateUser(ctx.from);
    ctx.state.user = user;
    return next();
  }
  // If there's no `from`, we can't identify the user.
  // We will let it pass for now, but most handlers will probably ignore it.
  return next();
});

console.log('Bot instance created. Launching...');

// Register handlers
bot.command('start', startHandler);
bot.command('mode', modeHandler);

// Listen for any message that contains a URL
bot.on(message('url'), linkHandler);

// Handle inline queries
bot.on('inline_query', inlineQueryHandler);

bot.launch(() => {
  console.log('Bot started successfully');
});

// Enable graceful stop
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
