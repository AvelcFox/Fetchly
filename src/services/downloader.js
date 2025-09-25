const fetch = require('node-fetch');
const { config } = require('../config');
const { downloadFromFa } = require('./fa-downloader');
const { downloadFromTwitter } = require('./twitter-downloader');

/**
 * Downloads content from a given social media URL.
 * This function acts as a dispatcher, calling the appropriate
 * handler based on the URL's domain.
 * @param {string} url The URL of the post.
 * @returns {Promise<PostContent | null>} A PostContent object or null if download fails or the source is not supported.
 */
const downloadContent = async (url) => {
  try {
    if (isRedditUrl(url)) {
      console.log(`[DownloaderService] Handling Reddit URL: ${url}`);
      return await _downloadFromReddit(url);
    }
    if (isFaUrl(url)) {
        console.log(`[DownloaderService] Handling Fur Affinity URL: ${url}`);
        const cookies = { a: config.FA_COOKIE_A, b: config.FA_COOKIE_B };
        if (!cookies.a || !cookies.b) {
            console.error('[DownloaderService] Fur Affinity cookies are not set in .env file.');
            return null;
        }
        return await downloadFromFa(url, cookies);
    }
    if (isTwitterUrl(url)) {
        console.log(`[DownloaderService] Handling Twitter URL: ${url}`);
        return await downloadFromTwitter(url);
    }

    console.warn(`[DownloaderService] Source not supported for URL: ${url}`);
    return null;
  } catch (error) {
    console.error(`[DownloaderService] Failed to download content from ${url}:`, error);
    return null;
  }
};

/**
 * Checks if a URL is a Reddit URL.
 * @param {string} url The URL to check.
 * @returns {boolean} True if the URL is from Reddit, false otherwise.
 */
const isRedditUrl = (url) => {
  try {
    const parsedUrl = new URL(url);
    return parsedUrl.hostname.includes('reddit.com') || parsedUrl.hostname.includes('redd.it');
  } catch (error) {
    return false;
  }
};

const isFaUrl = (url) => {
    try {
        const parsedUrl = new URL(url);
        return parsedUrl.hostname.includes('furaffinity.net');
    } catch (error) {
        return false;
    }
}

const isTwitterUrl = (url) => {
    try {
        const parsedUrl = new URL(url);
        return parsedUrl.hostname.includes('twitter.com') || parsedUrl.hostname.includes('x.com');
    } catch (error) {
        return false;
    }
}

/**
 * Downloads content from a Reddit URL by fetching its JSON representation.
 * @param {string} url The Reddit URL.
 * @returns {Promise<PostContent | null>} A PostContent object or null.
 */
const _downloadFromReddit = async (url) => {
  let targetUrl = url;

  // If the URL is a short share link, we need to resolve it to the full URL first.
  if (url.includes('/s/')) {
    try {
      const initialResponse = await fetch(url, { redirect: 'follow' });
      targetUrl = initialResponse.url;
      console.log(`[RedditDownloader] Resolved short URL to: ${targetUrl}`);
    } catch (error) {
      console.error(`[RedditDownloader] Failed to resolve short URL ${url}:`, error);
      return null;
    }
  }

  // Clean up the URL by removing any query parameters.
  const cleanedUrl = new URL(targetUrl);
  cleanedUrl.search = ''; // Remove all query parameters like ?utm_source=...

  // Construct the .json URL from the cleaned URL.
  const jsonUrl = cleanedUrl.href.endsWith('/') ? `${cleanedUrl.href.slice(0, -1)}.json` : `${cleanedUrl.href}.json`;

  console.log(`[RedditDownloader] Fetching JSON from: ${jsonUrl}`);

  const response = await fetch(jsonUrl, {
    headers: {
      // Use a common browser User-Agent to avoid potential blocking
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0.0.0 Safari/537.36',
    },
  });

  if (!response.ok) {
    console.error(`[RedditDownloader] Failed to fetch JSON. Status: ${response.status}`);
    return null;
  }

  // Check if the response is actually JSON before trying to parse it.
  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    console.error(`[RedditDownloader] Expected JSON response, but got ${contentType}`);
    return null;
  }

  const data = await response.json();

  // The actual post data is usually the first element in the top-level array
  const post = data[0]?.data?.children[0]?.data;
  if (!post) {
    console.error('[RedditDownloader] Could not find post data in JSON response.');
    return null;
  }

  const text = post.title || null;
  const media = [];

  // Case 1: Simple image or video post
  if (post.post_hint === 'image' || post.post_hint === 'hosted:video') {
    media.push({
      type: post.post_hint === 'image' ? 'photo' : 'video',
      url: post.url_overridden_by_dest,
    });
  }
  // Case 2: Reddit video with separate audio
  else if (post.is_video && post.media?.reddit_video) {
    // For simplicity, we'll take the video stream without audio.
    // Merging with audio would require ffmpeg.
    media.push({
      type: 'video',
      url: post.media.reddit_video.fallback_url,
    });
  }
  // Case 3: Gallery post
  else if (post.is_gallery && post.media_metadata) {
    for (const mediaId in post.media_metadata) {
      const mediaItem = post.media_metadata[mediaId];
      if (mediaItem.status === 'valid' && mediaItem.e === 'Image') {
        media.push({
          type: 'photo',
          url: mediaItem.s.u, // URL of the image
        });
      }
    }
  }
  // Case 4: A simple link to an image
  else if (post.url && (post.url.endsWith('.jpg') || post.url.endsWith('.png'))) {
    media.push({ type: 'photo', url: post.url });
  }

  if (media.length === 0) {
    console.warn(`[RedditDownloader] No media could be extracted for URL: ${url}`);
    return null;
  }

  return { text, media };
};

module.exports = { downloadContent };