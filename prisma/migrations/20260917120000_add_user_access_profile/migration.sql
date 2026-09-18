-- Perfil de acesso por usuário dentro de cada empresa.
-- Ausência de linha = acesso completo (comportamento legado preservado).
CREATE TABLE IF NOT EXISTS "UserAccessProfile" (
    "userId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "canViewTotals" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserAccessProfile_pkey" PRIMARY KEY ("userId","companyId")
);

CREATE INDEX IF NOT EXISTS "UserAccessProfile_companyId_idx" ON "UserAccessProfile"("companyId");

DO $do$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'UserAccessProfile_userId_companyId_fkey'
    ) THEN
        ALTER TABLE "UserAccessProfile"
            ADD CONSTRAINT "UserAccessProfile_userId_companyId_fkey"
            FOREIGN KEY ("userId", "companyId") REFERENCES "UserCompany"("userId", "companyId")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END
$do$;
