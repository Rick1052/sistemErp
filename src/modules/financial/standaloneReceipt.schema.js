import { z } from 'zod';

const money = z.preprocess((val) => {
  if (val === '' || val === null || val === undefined) return 0;
  const num = Number(val);
  return isNaN(num) ? 0 : num;
}, z.number().positive('O valor do recibo deve ser maior que zero'));

const optionalUUID = z.preprocess((val) => {
  if (val === '' || val === null || val === undefined) return undefined;
  return val;
}, z.string().uuid().optional());

export const createStandaloneReceiptSchema = z.object({
  /// RECEIVABLE = empresa recebeu; PAYABLE = empresa pagou. Cada um numera à parte.
  type: z.enum(['RECEIVABLE', 'PAYABLE']).optional().default('RECEIVABLE'),
  clientId: optionalUUID,
  supplierId: optionalUUID,
  payerName: z.string().trim().min(1, 'Informe de quem o valor foi recebido'),
  payerDocument: z.string().trim().optional(),
  amount: money,
  description: z.string().trim().min(1, 'Informe a que o recebimento se refere'),
  // String crua: parseDateInput ancora "YYYY-MM-DD" no meio-dia UTC para o recibo
  // não sair com o dia anterior no fuso do Brasil.
  date: z.string().or(z.date()).optional(),
});
