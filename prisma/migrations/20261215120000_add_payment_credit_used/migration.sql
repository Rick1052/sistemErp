-- Baixa de contas a receber usando crédito em conta do cliente.
-- FinancialRecordPayment.creditUsed = parte da baixa que foi paga com o saldo em
-- haver do cliente (não passa pelo banco). Aditivo: baixas antigas ficam com 0.
ALTER TABLE "FinancialRecordPayment"
  ADD COLUMN IF NOT EXISTS "creditUsed" DECIMAL(15,2) NOT NULL DEFAULT 0;
