-- Jours de connexion (defis de connexion journaliere et hebdomadaire).
CREATE TABLE "LoginDay" (
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LoginDay_pkey" PRIMARY KEY ("userId","day")
);

ALTER TABLE "LoginDay" ADD CONSTRAINT "LoginDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
