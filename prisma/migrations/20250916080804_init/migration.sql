-- CreateTable
CREATE TABLE "User" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "username" TEXT,
    "firstName" TEXT NOT NULL,
    "isSubscribed" BOOLEAN NOT NULL DEFAULT true,
    "currentMode" TEXT NOT NULL DEFAULT 'CHANNEL'
);

-- CreateTable
CREATE TABLE "PublishSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "profileType" TEXT NOT NULL,
    "destinationChannelId" TEXT,
    "outputFormat" TEXT NOT NULL DEFAULT 'FULL',
    "includeAuthor" BOOLEAN NOT NULL DEFAULT true,
    "includeSourceLink" BOOLEAN NOT NULL DEFAULT true,
    "translateToRussian" BOOLEAN NOT NULL DEFAULT false,
    "postUncompressedInComments" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "PublishSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReplySettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "isCompressed" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "ReplySettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "PublishSettings_userId_profileType_key" ON "PublishSettings"("userId", "profileType");

-- CreateIndex
CREATE UNIQUE INDEX "ReplySettings_userId_key" ON "ReplySettings"("userId");
