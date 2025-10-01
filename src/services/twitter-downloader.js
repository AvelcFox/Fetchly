const fetch = require('node-fetch');

const downloadFromTwitter = async (url, nitterInstance) => {
  if (!nitterInstance) {
    console.error('[TwitterDownloader] Nitter instance is not configured.');
    return null;
  }

  try {
    const originalUrl = new URL(url);
    // Clean up the URL by removing any fragments like #m
    originalUrl.hash = '';
    const nitterUrl = `https://${nitterInstance}${originalUrl.pathname}`;

    console.log(`[TwitterDownloader] Fetching from Nitter URL: ${nitterUrl}`);

    const response = await fetch(nitterUrl, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0.0.0 Safari/537.36'
        }
    });

    if (!response.ok) {
        console.error(`[TwitterDownloader] Failed to fetch Nitter page. Status: ${response.status}`);
        return null;
    }

    const html = await response.text();

    // Extract tweet text, cleaning up HTML tags
    const textMatch = html.match(/<div class="tweet-content media-body".*?>(.*?)<\/div>/s);
    const text = textMatch ? textMatch[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>?/gm, '').trim() : null;

    const media = [];

    // Extract high-resolution images
    const imageRegex = /<a href="(\/pic\/orig\/[^"]+)" class="still-image"/g;
    let imageMatch;
    while ((imageMatch = imageRegex.exec(html)) !== null) {
        const imageUrl = `https://${nitterInstance}${imageMatch[1]}`;
        media.push({ type: 'photo', url: imageUrl });
    }

    // Extract videos
    const videoRegex = /<video.*?<source src="(\/video\/[^"]+)"/g;
    let videoMatch;
    while ((videoMatch = videoRegex.exec(html)) !== null) {
        const videoUrl = `https://${nitterInstance}${videoMatch[1]}`;
        media.push({ type: 'video', url: videoUrl });
    }

    if (!text && media.length === 0) {
        console.error('[TwitterDownloader] Could not extract any content from Nitter page.');
        return null;
    }

    return { text, media };

  } catch (error) {
    console.error(`[TwitterDownloader] Failed to download content from ${url}:`, error);
    return null;
  }
};

module.exports = { downloadFromTwitter };