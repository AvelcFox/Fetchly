import fetch from 'node-fetch';

export interface PostContent {
  text: string | null;
  media: { type: 'photo' | 'video'; url: string }[];
}

/**
 * Downloads content from a given social media URL.
 * This function acts as a dispatcher, calling the appropriate
 * handler based on the URL's domain.
 * @param url The URL of the post.
 * @returns A PostContent object or null if download fails or the source is not supported.
 */
export const downloadContent = async (url: string): Promise<PostContent | null> => {
  try {
    if (isRedditUrl(url)) {
      console.log(`[DownloaderService] Handling Reddit URL: ${url}`);
      return await _downloadFromReddit(url);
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
 * @param url The URL to check.
 * @returns True if the URL is from Reddit, false otherwise.
 */
const isRedditUrl = (url: string): boolean => {
  try {
    const parsedUrl = new URL(url);
    return parsedUrl.hostname.includes('reddit.com') || parsedUrl.hostname.includes('redd.it');
  } catch (error) {
    return false;
  }
};

/**
 * Downloads content from a Reddit URL by fetching its JSON representation.
 * @param url The Reddit URL.
 * @returns A PostContent object or null.
 */
const _downloadFromReddit = async (url: string): Promise<PostContent | null> => {
  // Construct the .json URL
  const jsonUrl = url.endsWith('/') ? `${url.slice(0, -1)}.json` : `${url}.json`;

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

  const data = await response.json();

  // The actual post data is usually the first element in the top-level array
  const post = data[0]?.data?.children[0]?.data;
  if (!post) {
    console.error('[RedditDownloader] Could not find post data in JSON response.');
    return null;
  }

  const text = post.title || null;
  const media: { type: 'photo' | 'video'; url: string }[] = [];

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