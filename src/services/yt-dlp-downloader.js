const ytdl = require('yt-dlp-exec');

const downloadWithYtDlp = async (url) => {
  try {
    console.log(`[yt-dlp] Downloading video from: ${url}`);
    const result = await ytdl(url, {
      dumpSingleJson: true,
      noWarnings: true,
      noCallHome: true,
      noCheckCertificate: true,
    });

    if (!result) {
      console.error(`[yt-dlp] No data returned for ${url}`);
      return null;
    }

    const videoUrl = result.url;
    if (!videoUrl) {
      console.error(`[yt-dlp] Could not extract video URL from ${url}`);
      return null;
    }

    return {
      type: 'video',
      url: videoUrl,
      source: 'yt-dlp',
    };
  } catch (error) {
    console.error(`[yt-dlp] Failed to download video from ${url}:`, error.message);
    return null;
  }
};

module.exports = {
  downloadWithYtDlp,
};