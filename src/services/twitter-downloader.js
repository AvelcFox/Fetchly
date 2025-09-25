const fetch = require('node-fetch');

// This is a known public bearer token for Twitter's guest API. It might expire or change.
// I'm leaving this as is because it's the best option without a paid API.
const GUEST_BEARER_TOKEN = 'AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

const downloadFromTwitter = async (url) => {
    try {
        const tweetId = url.split('/status/')[1]?.split('?')[0];
        if (!tweetId) {
            console.error('[TwitterDownloader] Could not extract tweet ID from URL.');
            return null;
        }

        console.log(`[TwitterDownloader] Extracted tweet ID: ${tweetId}`);
        const apiUrl = `https://api.twitter.com/2/tweets/${tweetId}?expansions=attachments.media_keys&media.fields=url,variants`;

        const response = await fetch(apiUrl, {
            headers: {
                'Authorization': `Bearer ${GUEST_BEARER_TOKEN}`
            }
        });

        if (!response.ok) {
            console.error(`[TwitterDownloader] API request failed with status: ${response.status}`);
            return null;
        }

        const data = await response.json();

        const text = data.data?.text || null;
        const media = [];

        if (data.includes?.media) {
            for (const mediaItem of data.includes.media) {
                if (mediaItem.type === 'photo') {
                    media.push({ type: 'photo', url: mediaItem.url });
                } else if (mediaItem.type === 'video') {
                    // Find the video variant with the highest bitrate
                    const bestVariant = mediaItem.variants
                        .filter(v => v.content_type === 'video/mp4')
                        .sort((a, b) => (b.bit_rate || 0) - (a.bit_rate || 0))[0];
                    if (bestVariant) {
                        media.push({ type: 'video', url: bestVariant.url });
                    }
                }
            }
        }

        if (media.length === 0) {
            console.warn(`[TwitterDownloader] No media could be extracted for URL: ${url}`);
            // Still return text if available
        }

        return { text, media };

    } catch (error) {
        console.error(`[TwitterDownloader] Failed to download content from ${url}:`, error);
        return null;
    }
};

module.exports = { downloadFromTwitter };