# Telegram Post Fetcher Bot

This is a Telegram bot designed to fetch posts from various social media platforms (like Twitter/X and Reddit), process them, and either send them back to the user or post them to a configured channel.

The bot is built with TypeScript, Node.js, Telegraf, and Prisma.

## Features

- Fetches content (text and media) from post links.
- Two operating modes: "Reply to User" and "Post to Channel".
- Uses Google Gemini to automatically generate relevant hashtags.
- Per-user settings for different modes (configurable via commands - WIP).
- Inline mode for quick posting from any chat.
- Subscription-gated features (currently mocked).

## Prerequisites

- Node.js (v18 or newer recommended)
- npm

## Setup Instructions

1.  **Clone the repository:**
    ```bash
    git clone <repository_url>
    cd <repository_directory>
    ```

2.  **Install dependencies:**
    ```bash
    npm install
    ```

3.  **Create an environment file:**
    Copy the example environment file to a new `.env` file.
    ```bash
    cp .env.example .env
    ```

4.  **Configure environment variables:**
    Open the `.env` file and fill in the required values:
    - `TELEGRAM_BOT_TOKEN`: Your Telegram bot token from BotFather.
    - `GEMINI_API_KEY`: Your API key for the Google Gemini API.
    - `DATABASE_URL`: The connection string for your database. The default is `file:./dev.db` for SQLite.

5.  **Run the database migration:**
    This command will set up your database schema and generate the Prisma client.
    ```bash
    npx prisma migrate dev
    ```

## Running the Bot

-   **For development (with auto-reloading):**
    ```bash
    npm run dev
    ```

-   **For production:**
    First, build the TypeScript code:
    ```bash
    npm run build
    ```
    Then, run the compiled JavaScript:
    ```bash
    npm start
    ```

## Bot Commands

-   `/start` - Displays a welcome message.
-   `/mode` - Toggles the bot's operating mode between "Reply to User" and "Post to Channel".
-   `/settings` - (Work in Progress) Allows you to configure detailed settings.
