import { PrismaClient, User as UserModel, PublishSettings, ReplySettings, OperatingMode } from '@prisma/client';
import type { User } from 'telegraf/types';
import { ProfileType } from '@prisma/client';

const prisma = new PrismaClient();

// Define a more complete type for our user object, including relations
export type FullUser = UserModel & {
  publishSettings: PublishSettings[];
  replySettings: ReplySettings | null;
};

/**
 * Finds a user by their Telegram ID, or creates a new user if they don't exist.
 * Also ensures default settings profiles are created for new users.
 * @param from The user object from Telegraf's context (ctx.from).
 * @returns The user record from the database, including their settings.
 */
export const getOrCreateUser = async (from: User): Promise<FullUser> => {
  const existingUser = await prisma.user.findUnique({
    where: { id: from.id },
    include: {
      publishSettings: true,
      replySettings: true,
    },
  });

  if (existingUser) {
    return existingUser as FullUser;
  }

  // User does not exist, create them with default settings in a single transaction
  console.log(`[DBService] User ${from.id} not found. Creating new user.`);
  const newUser = await prisma.user.create({
    data: {
      id: from.id,
      username: from.username,
      firstName: from.first_name,
      // Prisma's nested writes create the related models automatically
      publishSettings: {
        create: [
          { profileType: ProfileType.CHANNEL }, // Default channel settings
          { profileType: ProfileType.INLINE },  // Default inline settings
        ],
      },
      replySettings: {
        create: {}, // Default reply settings (isCompressed: true)
      },
    },
    include: {
      publishSettings: true,
      replySettings: true,
    },
  });

  console.log(`[DBService] Created new user: ${newUser.id} - ${newUser.firstName}`);
  return newUser as FullUser;
};

/**
 * Updates the current operating mode for a user.
 * @param userId The Telegram user ID.
 * @param newMode The new mode to set.
 * @returns The updated user object.
 */
export const updateUserMode = async (userId: number, newMode: OperatingMode): Promise<FullUser> => {
  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: { currentMode: newMode },
    include: {
      publishSettings: true,
      replySettings: true,
    },
  });
  console.log(`[DBService] Updated user ${userId} mode to ${newMode}`);
  return updatedUser as FullUser;
};

import { Prisma } from '@prisma/client';

// We will add more functions here later to update settings.

/**
 * Updates the publish settings for a specific user and profile type.
 * @param userId The user's Telegram ID.
 * @param profileType The profile to update ('CHANNEL' or 'INLINE').
 * @param data The partial data to update.
 */
export const updatePublishSettings = async (
  userId: number,
  profileType: ProfileType,
  data: Prisma.PublishSettingsUpdateInput,
) => {
  await prisma.publishSettings.update({
    where: {
      user_id_profileType: {
        userId,
        profileType,
      },
    },
    data,
  });
  console.log(`[DBService] Updated publish settings for user ${userId}, profile ${profileType}`);
};
