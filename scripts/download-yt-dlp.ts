import YTDlpWrap from 'yt-dlp-wrap';
import path from 'path';
import fs from 'fs';

const downloadYtDlp = async () => {
  try {
    console.log('Downloading latest yt-dlp binary...');
    const binDir = path.resolve(__dirname, '..', 'bin');

    if (!fs.existsSync(binDir)) {
      fs.mkdirSync(binDir);
    }

    // The first argument should be the full file path for the binary
    const binaryPath = path.join(binDir, 'yt-dlp');

    await YTDlpWrap.downloadFromGithub(binaryPath);
    console.log('yt-dlp binary downloaded successfully to:', binaryPath);
  } catch (error) {
    console.error('Error downloading yt-dlp binary:', error);
    process.exit(1);
  }
};

downloadYtDlp();
