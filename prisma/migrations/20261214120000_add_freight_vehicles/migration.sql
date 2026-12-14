-- Veículos de frete (carreta, caminhão etc.) e vínculo com o pedido de venda.
-- Migration exclusivamente aditiva e idempotente: pode rodar mais de uma vez.

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'FreightVehicleType') THEN
    CREATE TYPE "FreightVehicleType" AS ENUM (
      'CARRETA', 'CAMINHAO', 'TRUCK', 'TOCO', 'BITREM', 'VAN', 'UTILITARIO', 'OUTRO'
    );
  END IF;
END
$do$;

-- Sequência interna por empresa, no padrão dos demais cadastros.
ALTER TABLE "CompanySequence"
  ADD COLUMN IF NOT EXISTS "freightVehicleSeq" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "FreightVehicle" (
  "id" TEXT NOT NULL,
  "cod" INTEGER NOT NULL,
  "companyId" TEXT NOT NULL,
  "type" "FreightVehicleType" NOT NULL,
  "plate" TEXT NOT NULL,
  "description" TEXT,
  "status" "Status" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "FreightVehicle_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FreightVehicle_plate_not_blank" CHECK (length("plate") > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS "FreightVehicle_companyId_cod_key"
  ON "FreightVehicle"("companyId", "cod");

CREATE UNIQUE INDEX IF NOT EXISTS "FreightVehicle_companyId_plate_key"
  ON "FreightVehicle"("companyId", "plate");

CREATE UNIQUE INDEX IF NOT EXISTS "FreightVehicle_companyId_id_key"
  ON "FreightVehicle"("companyId", "id");

CREATE INDEX IF NOT EXISTS "FreightVehicle_companyId_status_idx"
  ON "FreightVehicle"("companyId", "status");

ALTER TABLE "Sale" ADD COLUMN IF NOT EXISTS "freightVehicleId" TEXT;

CREATE INDEX IF NOT EXISTS "Sale_companyId_freightVehicleId_idx"
  ON "Sale"("companyId", "freightVehicleId");

DO $do$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FreightVehicle_companyId_fkey') THEN
    ALTER TABLE "FreightVehicle"
      ADD CONSTRAINT "FreightVehicle_companyId_fkey"
      FOREIGN KEY ("companyId") REFERENCES "Company"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  -- FK composta: o pedido só aponta para veículo da mesma empresa.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Sale_companyId_freightVehicleId_fkey') THEN
    ALTER TABLE "Sale"
      ADD CONSTRAINT "Sale_companyId_freightVehicleId_fkey"
      FOREIGN KEY ("companyId", "freightVehicleId")
      REFERENCES "FreightVehicle"("companyId", "id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END
$do$;
