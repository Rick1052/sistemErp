-- Recibo avulso: numeração sequencial por empresa e 2ª via.
-- De propósito NÃO gera lançamento financeiro: nada aqui toca caixa, DRE ou extrato.

-- AlterTable
ALTER TABLE "CompanySequence" ADD COLUMN "standaloneReceiptSeq" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "StandaloneReceipt" (
    "id" TEXT NOT NULL,
    "cod" INTEGER NOT NULL,
    "companyId" TEXT NOT NULL,
    "clientId" TEXT,
    "payerName" TEXT NOT NULL,
    "payerDocument" TEXT,
    "amount" DECIMAL(15,2) NOT NULL,
    "description" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StandaloneReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StandaloneReceipt_companyId_idx" ON "StandaloneReceipt"("companyId");

-- CreateIndex
CREATE INDEX "StandaloneReceipt_companyId_date_idx" ON "StandaloneReceipt"("companyId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "StandaloneReceipt_companyId_cod_key" ON "StandaloneReceipt"("companyId", "cod");

-- AddForeignKey
ALTER TABLE "StandaloneReceipt" ADD CONSTRAINT "StandaloneReceipt_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StandaloneReceipt" ADD CONSTRAINT "StandaloneReceipt_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StandaloneReceipt" ADD CONSTRAINT "StandaloneReceipt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
