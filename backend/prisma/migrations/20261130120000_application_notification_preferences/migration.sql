CREATE TABLE "ApplicationNotificationPreference" (
  "userId" UUID NOT NULL,
  "applicationUpdates" BOOLEAN NOT NULL DEFAULT true,
  "interviews" BOOLEAN NOT NULL DEFAULT true,
  "reminders" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ApplicationNotificationPreference_pkey" PRIMARY KEY ("userId"),
  CONSTRAINT "ApplicationNotificationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);