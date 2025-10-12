const dotenv = require('dotenv');
const { z } = require('zod');

// Load environment variables from .env file
dotenv.config();

const envSchema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1, { message: 'Telegram bot token is required' }),
  GEMINI_API_KEY: z.string().min(1, { message: 'Gemini API key is required' }),
  SPECIAL_GROUP_ID: z.string().min(1, { message: 'Telegram group ID is required' }),
  ADMIN_ID: z.string().min(1, { message: 'Admin user ID is required' }),
  FA_COOKIE_A: z.string().optional(),
  FA_COOKIE_B: z.string().optional(),
  NITTER_INSTANCE: z.string().optional().default('nitter.net'),
  POST_DELAY_MS: z.preprocess(
    (val) => (val ? parseInt(String(val), 10) : undefined),
    z.number().int().positive().optional().default(2000)
  ),
});

// We use safeParse to handle potential errors gracefully
const parsedConfig = envSchema.safeParse(process.env);

if (!parsedConfig.success) {
  console.error(
    '❌ Invalid environment variables:',
    parsedConfig.error.flatten().fieldErrors,
  );
  // Exiting the process is a good practice if config is invalid.
  process.exit(1);
}

// Export the validated and typed configuration
module.exports = {
    config: parsedConfig.data
};