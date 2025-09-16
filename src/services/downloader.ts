import YTDlpWrap from 'yt-dlp-wrap';
import path from 'path';

export interface PostContent {
  text: string | null;
  media: { type: 'photo' | 'video'; url: string }[];
}

// Get the path to the yt-dlp binary downloaded by our script
const ytDlpPath = path.resolve(__dirname, '..', '..', 'bin', 'yt-dlp');
const ytDlpWrap = new YTDlpWrap(ytDlpPath);

/**
 * Downloads content from a given social media URL using yt-dlp.
 * @param url The URL of the post.
 * @returns A PostContent object or null if download fails.
 */
export const downloadContent = async (url: string): Promise<PostContent | null> => {
  try {
    console.log(`[DownloaderService] Fetching metadata from: ${url}`);
    const metadata = await ytDlpWrap.getVideoInfo(url);

    const media: { type: 'photo' | 'video'; url: string }[] = [];

    // yt-dlp uses 'entries' for posts with multiple media (galleries)
    if (metadata.entries && Array.isArray(metadata.entries)) {
      for (const entry of metadata.entries) {
        media.push({
          type: entry.duration ? 'video' : 'photo',
          url: entry.url,
        });
      }
    } else if (metadata.url) {
      // Handle single media posts
      media.push({
        type: metadata.duration ? 'video' : 'photo',
        url: metadata.url,
      });
    }

    if (media.length === 0) {
      console.warn(`[DownloaderService] No media found for URL: ${url}`);
      return null;
    }

    // Use description, fallback to title for the post text
    return {
      text: metadata.description || metadata.title || null,
      media,
    };

  } catch (error) {
    console.error(`[DownloaderService] Failed to download content from ${url}:`, error);
    return null;
  }
};
