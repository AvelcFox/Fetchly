import { model } from './gemini';

/**
 * Translates a given text to Russian using the Gemini API.
 * @param text The text to translate.
 * @returns The translated text, or the original text if translation fails.
 */
export const translateText = async (text: string | null): Promise<string | null> => {
  if (!text || !text.trim()) {
    return text;
  }

  try {
    const prompt = `Translate the following text to Russian. Return only the translated text, without any additional comments or explanations.\n\nText: "${text}"`;

    console.log('[TranslatorService] Translating text...');
    const result = await model.generateContent(prompt);
    const response = result.response;
    const translatedText = response.text();

    console.log('[TranslatorService] Text translated successfully.');
    return translatedText.trim();
  } catch (error) {
    console.error('[TranslatorService] Error translating text:', error);
    // On error, return the original text to not break the flow
    return text;
  }
};
