import { z } from 'zod';

// As chaves são validadas contra o catálogo no service (normalizePermissions),
// que também descarta o que não existir — aqui só garantimos o formato.
export const setUserAccessSchema = z.object({
  permissions: z.array(z.string()).max(500),
  canViewTotals: z.boolean().optional(),
});
