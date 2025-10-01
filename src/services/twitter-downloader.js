const fetch = require('node-fetch');

const OEMBED_ENDPOINT = 'https://publish.twitter.com/oembed';

const downloadFromTwitter = async (url) => {
  try {
    const requestUrl = `${OEMBED_ENDPOINT}?url=${encodeURIComponent(url)}&omit_script=true`;
    console.log(`[TwitterDownloader] Fetching from oEmbed URL: ${requestUrl}`);

    const response = await fetch(requestUrl);
    if (!response.ok) {
      console.error(`[TwitterDownloader] oEmbed request failed with status: ${response.status}`);
      return null;
    }

    const data = await response.json();
    const html = data.html;

    if (!html) {
      console.error('[TwitterDownloader] No HTML found in oEmbed response.');
      return null;
    }

    // Extract tweet text from the <p> tag within the blockquote
    const textMatch = html.match(/<p lang=".*?" dir=".*?">(.*?)<\/p>/s);
    let text = textMatch ? textMatch[1].replace(/<a href=".*?">.*?<\/a>/g, '').trim() : null; // Remove links from text
    text = text.replace(/<br>/g, '\n'); // Preserve line breaks

    // IMPORTANT: The oEmbed endpoint does NOT provide direct media URLs.
    // It only provides the HTML for embedding, which is insufficient for downloading media.
    // This implementation can only extract text.
    const media = [];

    if (!text) {
        console.error('[TwitterDownloader] Could not extract any content from oEmbed response.');
        return null;
    }

    return { text, media };

  } catch (error) {
    console.error(`[TwitterDownloader] Failed to download content from ${url}:`, error);
    return null;
  }
};

module.exports = { downloadFromTwitter };