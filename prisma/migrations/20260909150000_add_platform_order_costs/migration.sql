-- Custo das plataformas de venda (Shopify, Appmax, Yampi) por pedido.
--
-- Nenhuma das plataformas devolve a taxa real no pedido: a Yampi fatura um
-- percentual semanalmente, a Shopify cobra a taxa de gateway externo na fatura
-- dela e a Appmax trabalha com percentual negociado. O custo por pedido é
-- calculado pela regra configurada no app e gravado aqui.
--
-- Aplicar depois de 20260909140000_add_app_installations.

-- Token de webhook por instalação (a Appmax só notifica por push e não
-- conhece o companyId; o token na URL identifica o tenant)
ALTER TABLE "AppInstallation" ADD COLUMN "webhookToken" TEXT;

CREATE UNIQUE INDEX "AppInstallation_webhookToken_key" ON "AppInstallation"("webhookToken");

-- Soma das taxas das plataformas neste pedido. O líquido é total - platformFeeTotal.
ALTER TABLE "Sale" ADD COLUMN "platformFeeTotal" DECIMAL(15,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "SalePlatformOrder" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    -- Nulo enquanto o pedido externo ainda não corresponde a uma venda:
    -- a própria tabela é a fila de pendentes, com o custo já calculado.
    "saleId" TEXT,
    "appKey" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "externalNumber" TEXT,
    "externalStatus" TEXT,
    "customerEmail" TEXT,
    "paidAt" TIMESTAMP(3),
    "baseAmount" DECIMAL(15,2) NOT NULL,
    "feePercent" DECIMAL(7,4) NOT NULL DEFAULT 0,
    "feeFixed" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "feeAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalePlatformOrder_pkey" PRIMARY KEY ("id")
);

-- Um pedido de uma plataforma só pode entrar uma vez por empresa
CREATE UNIQUE INDEX "SalePlatformOrder_companyId_appKey_externalId_key" ON "SalePlatformOrder"("companyId", "appKey", "externalId");

CREATE INDEX "SalePlatformOrder_saleId_idx" ON "SalePlatformOrder"("saleId");

-- Casamento do mesmo pedido entre plataformas diferentes
CREATE INDEX "SalePlatformOrder_companyId_customerEmail_idx" ON "SalePlatformOrder"("companyId", "customerEmail");

-- Fila de pendentes
CREATE INDEX "SalePlatformOrder_companyId_saleId_idx" ON "SalePlatformOrder"("companyId", "saleId");

-- AddForeignKey
ALTER TABLE "SalePlatformOrder" ADD CONSTRAINT "SalePlatformOrder_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
