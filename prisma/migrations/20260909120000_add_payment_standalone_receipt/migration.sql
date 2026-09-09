-- Recibo avulso de PAGAMENTO (contas a pagar), ao lado do de recebimento.
-- Cada tipo tem numeração própria: são dois talões distintos, por isso a chave
-- única passa a incluir o tipo e a sequência de pagamento é uma coluna nova.
-- Continua sem gerar lançamento financeiro: nada aqui toca caixa, DRE ou extrato.

-- CreateEnum
CREATE TYPE "StandaloneReceiptType" AS ENUM ('RECEIVABLE', 'PAYABLE');

-- AlterTable: os recibos já emitidos são todos de recebimento
ALTER TABLE "StandaloneReceipt" ADD COLUMN "type" "StandaloneReceiptType" NOT NULL DEFAULT 'RECEIVABLE';
ALTER TABLE "StandaloneReceipt" ADD COLUMN "supplierId" TEXT;

-- AlterTable
ALTER TABLE "CompanySequence" ADD COLUMN "standalonePaymentReceiptSeq" INTEGER NOT NULL DEFAULT 0;

-- A unicidade passa a ser por série: (empresa, tipo, número)
DROP INDEX IF EXISTS "StandaloneReceipt_companyId_cod_key";
CREATE UNIQUE INDEX "StandaloneReceipt_companyId_type_cod_key" ON "StandaloneReceipt"("companyId", "type", "cod");

DROP INDEX IF EXISTS "StandaloneReceipt_companyId_date_idx";
CREATE INDEX "StandaloneReceipt_companyId_type_date_idx" ON "StandaloneReceipt"("companyId", "type", "date");

-- AddForeignKey
ALTER TABLE "StandaloneReceipt" ADD CONSTRAINT "StandaloneReceipt_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;
