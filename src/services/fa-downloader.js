const fetch = require('node-fetch');

const downloadFromFa = async (url, cookies) => {
    try {
        const response = await fetch(url, {
            headers: {
                'Cookie': `a=${cookies.a}; b=${cookies.b}`
            }
        });

        if (!response.ok) {
            console.error(`[FADownloader] Failed to fetch page. Status: ${response.status}`);
            return null;
        }

        const html = await response.text();

        // Extract the download link from the HTML
        const downloadLinkMatch = html.match(/<a href="(\/\/d\.furaffinity\.net\/.*?)">Download<\/a>/);
        if (!downloadLinkMatch || !downloadLinkMatch[1]) {
            console.error('[FADownloader] Could not find download link in page HTML.');
            return null;
        }
        const downloadUrl = `https:${downloadLinkMatch[1]}`;

        // Extract the title from the HTML
        const titleMatch = html.match(/<div class="submission-title">\s*<h2>(.*?)<\/h2>/);
        const title = titleMatch ? titleMatch[1] : null;

        return {
            text: title,
            media: [{
                type: 'photo', // Assuming photo for now, can be improved later
                url: downloadUrl
            }]
        };

    } catch (error) {
        console.error(`[FADownloader] Failed to download content from ${url}:`, error);
        return null;
    }
};

module.exports = {
    downloadFromFa
};