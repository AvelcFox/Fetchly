import { User as UserModel, PublishSettings, ReplySettings, OperatingMode, Prisma, ProfileType } from '@prisma/client';
import type { User as TelegramUser } from 'telegraf/types';
import * as fs from 'fs/promises';
import * as path from 'path';
import { prisma } from './db';
import { config } from '../config';

// Define a more complete type for our user object, including relations
export type FullUser = UserModel & {
  publishSettings: PublishSettings[];
  replySettings: ReplySettings | null;
};

export interface IDataService {
  getOrCreateUser(from: TelegramUser): Promise<FullUser>;
  updateUserMode(userId: number, newMode: OperatingMode): Promise<FullUser>;
  updatePublishSettings(
    userId: number,
    profileType: ProfileType,
    data: Prisma.PublishSettingsUpdateInput,
  ): Promise<void>;
}

// --- JSON Implementation ---

const JSON_DB_PATH = path.join(__dirname, '..', '..', 'prisma', 'users.json');

type DbData = {
  users: FullUser[];
};

class JsonDataService implements IDataService {
  private data: DbData = { users: [] };

  constructor() {
    this.loadData();
  }

  private async loadData(): Promise<void> {
    try {
      const fileContent = await fs.readFile(JSON_DB_PATH, 'utf-8');
      this.data = JSON.parse(fileContent);
    } catch (e) {
      const error = e as { code?: string };
      if (error.code === 'ENOENT') {
        this.data = { users: [] };
        console.log('[JsonDataService] users.json not found. A new one will be created.');
      } else {
        throw e;
      }
    }
  }

  private async saveData(): Promise<void> {
    await fs.writeFile(JSON_DB_PATH, JSON.stringify(this.data, null, 2));
  }

  async getOrCreateUser(from: TelegramUser): Promise<FullUser> {
    let user = this.data.users.find(u => u.id === from.id);
    if (user) return user;

    console.log(`[JsonDataService] User ${from.id} not found. Creating new user.`);
    const newUser: FullUser = {
      id: from.id,
      username: from.username || null,
      firstName: from.first_name,
      isSubscribed: true,
      currentMode: OperatingMode.CHANNEL,
      publishSettings: [
        { id: 1, userId: from.id, profileType: ProfileType.CHANNEL, destinationChannelId: null, outputFormat: 'FULL', includeAuthor: true, includeSourceLink: true, translateToRussian: false, postUncompressedInComments: false },
        { id: 2, userId: from.id, profileType: ProfileType.INLINE, destinationChannelId: null, outputFormat: 'FULL', includeAuthor: true, includeSourceLink: true, translateToRussian: false, postUncompressedInComments: false },
      ],
      replySettings: { id: 1, userId: from.id, isCompressed: true },
    };

    this.data.users.push(newUser);
    await this.saveData();
    console.log(`[JsonDataService] Created new user: ${newUser.id} - ${newUser.firstName}`);
    return newUser;
  }

  async updateUserMode(userId: number, newMode: OperatingMode): Promise<FullUser> {
    const userIndex = this.data.users.findIndex(u => u.id === userId);
    if (userIndex === -1) throw new Error(`[JsonDataService] User with ID ${userId} not found.`);
    this.data.users[userIndex].currentMode = newMode;
    await this.saveData();
    console.log(`[JsonDataService] Updated user ${userId} mode to ${newMode}`);
    return this.data.users[userIndex];
  }

  async updatePublishSettings(userId: number, profileType: ProfileType, data: Prisma.PublishSettingsUpdateInput): Promise<void> {
    const userIndex = this.data.users.findIndex(u => u.id === userId);
    if (userIndex === -1) throw new Error(`[JsonDataService] User with ID ${userId} not found.`);
    const user = this.data.users[userIndex];
    const settingsIndex = user.publishSettings.findIndex(s => s.profileType === profileType);
    if (settingsIndex === -1) throw new Error(`[JsonDataService] PublishSettings for profile ${profileType} not found for user ${userId}.`);
    Object.assign(user.publishSettings[settingsIndex], data);
    await this.saveData();
    console.log(`[JsonDataService] Updated publish settings for user ${userId}, profile ${profileType}`);
  }
}

// --- Prisma Implementation ---

class PrismaDataService implements IDataService {
  async getOrCreateUser(from: TelegramUser): Promise<FullUser> {
    const existingUser = await prisma.user.findUnique({
      where: { id: from.id },
      include: { publishSettings: true, replySettings: true },
    });
    if (existingUser) return existingUser as FullUser;

    console.log(`[PrismaDataService] User ${from.id} not found. Creating new user.`);
    const newUser = await prisma.user.create({
      data: {
        id: from.id,
        username: from.username,
        firstName: from.first_name,
        publishSettings: { create: [{ profileType: ProfileType.CHANNEL }, { profileType: ProfileType.INLINE }] },
        replySettings: { create: {} },
      },
      include: { publishSettings: true, replySettings: true },
    });
    console.log(`[PrismaDataService] Created new user: ${newUser.id} - ${newUser.firstName}`);
    return newUser as FullUser;
  }

  async updateUserMode(userId: number, newMode: OperatingMode): Promise<FullUser> {
    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: { currentMode: newMode },
      include: { publishSettings: true, replySettings: true },
    });
    console.log(`[PrismaDataService] Updated user ${userId} mode to ${newMode}`);
    return updatedUser as FullUser;
  }

  async updatePublishSettings(userId: number, profileType: ProfileType, data: Prisma.PublishSettingsUpdateInput): Promise<void> {
    await prisma.publishSettings.update({
      where: { userId_profileType: { userId, profileType } },
      data,
    });
    console.log(`[PrismaDataService] Updated publish settings for user ${userId}, profile ${profileType}`);
  }
}

// --- Factory and Export ---

function createDataService(): IDataService {
  if (config.DATA_SOURCE === 'json') {
    console.log('[DataService] Using JSON data source.');
    return new JsonDataService();
  } else {
    console.log('[DataService] Using Prisma data source.');
    return new PrismaDataService();
  }
}

export const dataService = createDataService();
