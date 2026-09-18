-- Aplicativos externos (Shopify, Appmax, ...) instalados por empresa.
-- O catálogo de apps vive em código (src/modules/apps/apps.catalog.js);
-- esta tabela guarda apenas o que é por tenant: credenciais (criptografadas),
-- configurações e o estado da conexão.

-- CreateEnum
CREATE TYPE "AppInstallationStatus" AS ENUM ('PENDING', 'CONNECTED', 'ERROR');

-- CreateTable
CREATE TABLE "AppInstallation" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "appKey" TEXT NOT NULL,
    "status" "AppInstallationStatus" NOT NULL DEFAULT 'PENDING',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "credentialsEnc" TEXT,
    "settings" JSONB,
    "lastSyncAt" TIMESTAMP(3),
    "lastErrorMessage" TEXT,
    "installedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppInstallation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AppInstallation_companyId_appKey_key" ON "AppInstallation"("companyId", "appKey");

-- CreateIndex
CREATE INDEX "AppInstallation_companyId_idx" ON "AppInstallation"("companyId");

-- AddForeignKey
ALTER TABLE "AppInstallation" ADD CONSTRAINT "AppInstallation_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
