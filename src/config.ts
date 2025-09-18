import dotenv from 'dotenv';
import { z } from 'zod';

// Load environment variables from .env file
dotenv.config();

const envSchema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().min(1, { message: 'Telegram bot token is required' }),
  GEMINI_API_KEY: z.string().min(1, { message: 'Gemini API key is required' }),
  DATABASE_URL: z.string().min(1, { message: 'Database URL is required' }),
  DATA_SOURCE: z.enum(['prisma', 'json']).optional().default('prisma'),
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
export const config = parsedConfig.data;
