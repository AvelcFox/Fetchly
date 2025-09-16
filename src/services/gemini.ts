import { GoogleGenerativeAI } from '@google/generative-ai';
import { config } from '../config';

// Initialize the Google Generative AI client
const genAI = new GoogleGenerativeAI(config.GEMINI_API_KEY);
export const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

/**
 * Generates relevant hashtags for a given text using the Gemini API.
 * @param text The text of the post.
 * @returns An array of hashtags (e.g., ['#новости', '#технологии']).
 */
export const getHashtags = async (text: string | null): Promise<string[]> => {
  if (!text || !text.trim()) {
    console.log('[GeminiService] No text provided, skipping hashtag generation.');
    return [];
  }

  try {
    const prompt =
      'Проанализируй следующий текст поста и предложи 3-5 релевантных хештегов на русском языке. ' +
      'В ответе должны быть только хештеги, разделенные пробелами, без лишних слов. ' +
      'Пример: #новости #технологии #ии\n\n' +
      `Текст поста: "${text}"`;

    console.log('[GeminiService] Generating hashtags...');
    const result = await model.generateContent(prompt);
    const response = result.response;
    const hashtagsText = response.text();

    // Clean up the response: find all words starting with #
    const hashtags = hashtagsText.match(/#\w+/g) || [];
    console.log(`[GeminiService] Generated hashtags: ${hashtags.join(' ')}`);

    return hashtags;
  } catch (error) {
    console.error('[GeminiService] Error generating hashtags:', error);
    // Return empty array on error to not break the main flow
    return [];
  }
};
