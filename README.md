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
- A [Supabase](https://supabase.com/) account for the PostgreSQL database.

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

3.  **Set up Supabase:**
    - Create a new project on Supabase.
    - Go to your project's **Settings > Database**.
    - Under **Connection string**, find the URI. This is your `DATABASE_URL`.

4.  **Create an environment file:**
    Copy the example environment file to a new `.env` file.
    ```bash
    cp .env.example .env
    ```

5.  **Configure environment variables:**
    Open the `.env` file and fill in the required values:
    - `TELEGRAM_BOT_TOKEN`: Your Telegram bot token from BotFather.
    - `GEMINI_API_KEY`: Your API key for the Google Gemini API.
    - `DATABASE_URL`: Your full PostgreSQL connection string from Supabase. **Important:** Make sure the URL ends with `?sslmode=require` for a successful connection.

6.  **Run the database migration:**
    This command will connect to your Supabase database, set up the schema, and generate the Prisma client.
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

## Troubleshooting

When running `npx prisma migrate dev`, you might encounter connection errors:

-   **`Error: P1001: Can't reach database server at ...`**
    This usually means your computer cannot connect to the Supabase server.
    -   Ensure you have a stable internet connection.
    -   Supabase may "pause" inactive projects. Go to your Supabase dashboard and make sure your project is active.
    -   Some corporate or public networks may block the PostgreSQL port (5432). Try a different network.

-   **`Error: P1000: Authentication failed against database server...`**
    This error is almost always caused by an incorrect password in your `DATABASE_URL`.
    -   Go to your Supabase project's **Settings > Database**.
    -   Under **Connection string**, copy the URI again.
    -   **Carefully replace** `[YOUR-PASSWORD]` in the string with your actual database password.
    -   Make sure there are no extra characters or spaces in the `DATABASE_URL` in your `.env` file.

## Bot Commands

-   `/start` - Displays a welcome message.
-   `/mode` - Toggles the bot's operating mode between "Reply to User" and "Post to Channel".
-   `/settings` - (Work in Progress) Allows you to configure detailed settings.
