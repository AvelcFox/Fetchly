const { Markup } = require('telegraf');
const { dataService } = require('../services/data');
const { ProfileType } = require('../types/enums');

const settingsHandler = async (ctx) => {
  if (!ctx.state.user) return;

  const keyboard = Markup.inlineKeyboard([
    [Markup.button.callback('📝 Формат поста', 'settings_format_channel')],
    [Markup.button.callback('👤 Настройки автора', 'settings_author_channel')],
    [Markup.button.callback('❌ Закрыть', 'settings_close')],
  ]);

  const message = '⚙️ *Настройки*\n\nЗдесь вы можете настроить формат постов для режима "Публикация в канал"\\.\n\nЧтобы задать канал для публикации, просто добавьте этого бота в ваш канал как администратора\\.';

  await ctx.replyWithMarkdownV2(message, keyboard);
};

const closeSettingsHandler = async (ctx) => {
  await ctx.deleteMessage();
};

const getFormatSettingsKeyboard = (settings) => {
  return Markup.inlineKeyboard([
    [Markup.button.callback(`${settings.includeText ? '✅' : '❌'} Текст поста`, 'toggle_text')],
    [Markup.button.callback(`${settings.includeHashtags ? '✅' : '❌'} Хештеги`, 'toggle_hashtags')],
    [Markup.button.callback(`${settings.includeSourceLink ? '✅' : '❌'} Ссылка на пост`, 'toggle_source_link')],
    [Markup.button.callback('⬅️ Назад', 'settings_main')],
  ]);
};

const formatSettingsHandler = async (ctx) => {
  if (!ctx.state.user) return;
  const user = ctx.state.user;
  const publishSettings = user.publishSettings.find(p => p.profileType === ProfileType.CHANNEL);

  if (!publishSettings) return;

  const message = '⚙️ *Настройки формата поста*\n\nВыберите, какие элементы включать в пост:';
  const keyboard = getFormatSettingsKeyboard(publishSettings);

  await ctx.editMessageText(message, { ...keyboard, parse_mode: 'MarkdownV2' });
};

const authorSettingsHandler = async (ctx) => {
  await ctx.answerCbQuery('Этот раздел находится в разработке.');
};

const createToggleHandler = (field) => async (ctx) => {
  if (!ctx.state.user) return;
  const user = ctx.state.user;
  const publishSettings = user.publishSettings.find(p => p.profileType === ProfileType.CHANNEL);

  if (!publishSettings) return;

  publishSettings[field] = !publishSettings[field];
  await dataService.updatePublishSettings(user.id, ProfileType.CHANNEL, { [field]: publishSettings[field] });

  const message = '⚙️ *Настройки формата поста*\n\nВыберите, какие элементы включать в пост:';
  const keyboard = getFormatSettingsKeyboard(publishSettings);

  await ctx.editMessageText(message, { ...keyboard, parse_mode: 'MarkdownV2' });
};

module.exports = {
    settingsHandler,
    closeSettingsHandler,
    formatSettingsHandler,
    authorSettingsHandler,
    toggleTextHandler: createToggleHandler('includeText'),
    toggleHashtagsHandler: createToggleHandler('includeHashtags'),
    toggleSourceLinkHandler: createToggleHandler('includeSourceLink'),
};