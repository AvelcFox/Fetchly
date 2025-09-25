const { GoogleGenerativeAI } = require('@google/generative-ai');
const { config } = require('../config');

// Initialize the Google Generative AI client
const genAI = new GoogleGenerativeAI(config.GEMINI_API_KEY);
const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });

/**
 * Generates relevant hashtags for a given text using the Gemini API.
 * @param {string | null} text The text of the post.
 * @returns {Promise<string[]>} An array of hashtags (e.g., ['#новости', '#технологии']).
 */
const getHashtags = async (text) => {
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

module.exports = { getHashtags };