import { z } from 'zod';

// O conteúdo de credentials/settings é validado no service contra os campos
// declarados no catálogo do app — aqui só garantimos o formato do envelope.
const valueRecord = z.record(z.union([z.string(), z.number(), z.boolean(), z.null()]));

export const installAppSchema = z.object({
  credentials: valueRecord.optional(),
  settings: valueRecord.optional(),
  enabled: z.boolean().optional(),
});

export const updateAppSchema = installAppSchema;

export const setEnabledSchema = z.object({
  enabled: z.boolean(),
});

export const attachOrderSchema = z.object({
  saleId: z.string().uuid(),
});
