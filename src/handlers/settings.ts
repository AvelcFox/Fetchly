import { Markup } from 'telegraf';
import { MyContext } from '../types/context';

export const settingsHandler = async (ctx: MyContext) => {
  if (!ctx.state.user) return;

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback('📢 Канал для публикации', 'settings_set_channel')],
    [Markup.button.callback('📝 Формат поста', 'settings_format_channel')],
    [Markup.button.callback('👤 Настройки автора', 'settings_author_channel')],
    // TODO: Add more buttons for other settings
    [Markup.button.callback('❌ Закрыть', 'settings_close')],
  ]);

  const message = '⚙️ *Настройки*\n\nВыберите, что вы хотите настроить для режима "Публикация в канал"\\.';

  // Use replyWithMarkdownV2 for better formatting control
  await ctx.replyWithMarkdownV2(message, keyboard);
};

export const closeSettingsHandler = async (ctx: MyContext) => {
  if (!ctx.state.user) return;
  await ctx.deleteMessage();
};

export const setChannelHandler = async (ctx: MyContext) => {
  if (!ctx.state.user) return;
  await ctx.answerCbQuery(); // Acknowledge the button press
  await ctx.reply(
    'Пожалуйста, перешлите мне любой пост из вашего канала, чтобы я мог его запомнить. ' +
    'Я должен быть администратором в этом канале с правом на отправку сообщений.'
  );
};
