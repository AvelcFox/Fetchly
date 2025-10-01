const fs = require('fs/promises');
const path = require('path');
const { OperatingMode, ProfileType } = require('../types/enums');

const JSON_DB_PATH = path.join(__dirname, '..', '..', 'db.json');

class JsonDataService {
  data = { users: [] };

  constructor() {
    this.loadData();
  }

  async loadData() {
    try {
      const fileContent = await fs.readFile(JSON_DB_PATH, 'utf-8');
      this.data = JSON.parse(fileContent);
    } catch (e) {
      if (e.code === 'ENOENT') {
        this.data = { users: [] };
        console.log('[JsonDataService] db.json not found. A new one will be created.');
      } else {
        throw e;
      }
    }
  }

  async saveData() {
    await fs.writeFile(JSON_DB_PATH, JSON.stringify(this.data, null, 2));
  }

  async getOrCreateUser(from) {
    let user = this.data.users.find(u => u.id === from.id);
    if (user) {
        // Ensure existing users have the new settings
        user.publishSettings.forEach(s => {
            if (s.includeText === undefined) s.includeText = true;
            if (s.includeHashtags === undefined) s.includeHashtags = true;
            if (s.includeSourceLink === undefined) s.includeSourceLink = true;
        });
        return user;
    }

    console.log(`[JsonDataService] User ${from.id} not found. Creating new user.`);
    const newUser = {
      id: from.id,
      username: from.username || null,
      firstName: from.first_name,
      isSubscribed: true,
      currentMode: OperatingMode.CHANNEL,
      publishSettings: [
        { id: 1, userId: from.id, profileType: ProfileType.CHANNEL, destinationChannelId: null, outputFormat: 'FULL', includeAuthor: true, translateToRussian: false, postUncompressedInComments: false, includeText: true, includeHashtags: true, includeSourceLink: true },
        { id: 2, userId: from.id, profileType: ProfileType.INLINE, destinationChannelId: null, outputFormat: 'FULL', includeAuthor: true, translateToRussian: false, postUncompressedInComments: false, includeText: true, includeHashtags: true, includeSourceLink: true },
      ],
      replySettings: { id: 1, userId: from.id, isCompressed: true },
    };

    this.data.users.push(newUser);
    await this.saveData();
    console.log(`[JsonDataService] Created new user: ${newUser.id} - ${newUser.firstName}`);
    return newUser;
  }

  async updateUserMode(userId, newMode) {
    const userIndex = this.data.users.findIndex(u => u.id === userId);
    if (userIndex === -1) throw new Error(`[JsonDataService] User with ID ${userId} not found.`);
    this.data.users[userIndex].currentMode = newMode;
    await this.saveData();
    console.log(`[JsonDataService] Updated user ${userId} mode to ${newMode}`);
    return this.data.users[userIndex];
  }

  async updatePublishSettings(userId, profileType, data) {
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

module.exports = {
    dataService: new JsonDataService()
};