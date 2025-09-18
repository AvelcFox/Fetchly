import { Markup } from 'telegraf';
import { MyContext } from '../types/context';

export const settingsHandler = async (ctx: MyContext) => {
  if (!ctx.state.user) return;

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback('📝 Формат поста', 'settings_format_channel')],
    [Markup.button.callback('👤 Настройки автора', 'settings_author_channel')],
    // TODO: Add more buttons for other settings
    [Markup.button.callback('❌ Закрыть', 'settings_close')],
  ]);

  const message = '⚙️ *Настройки*\n\nЗдесь вы можете настроить формат постов для режима "Публикация в канал"\\.\n\nЧтобы задать канал для публикации, просто добавьте этого бота в ваш канал как администратора\\.';

  // Use replyWithMarkdownV2 for better formatting control
  await ctx.replyWithMarkdownV2(message, keyboard);
};

export const closeSettingsHandler = async (ctx: MyContext) => {
  if (!ctx.state.user) return;
  await ctx.deleteMessage();
};
