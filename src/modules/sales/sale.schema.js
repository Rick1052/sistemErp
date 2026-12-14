import { z } from 'zod';

const robustNumber = (schema = z.number()) => z.preprocess((val) => {
  if (val === '' || val === null || val === undefined) return 0;
  const num = Number(val);
  return isNaN(num) ? 0 : num;
}, schema);

/**
 * Dinheiro opcional que PRESERVA `undefined` — ao contrário de robustNumber, que
 * converte ausência em 0. Numa edição, campo ausente significa "não mexa", não "zere".
 */
const optionalMoney = (schema = z.number()) => z.preprocess((val) => {
  if (val === '' || val === null || val === undefined) return undefined;
  const num = Number(val);
  return isNaN(num) ? undefined : num;
}, schema.optional());

const robustUUID = (isRequired = false) => z.preprocess((val) => {
  if (val === '' || val === null || val === undefined) return undefined;
  return val;
}, isRequired ? z.string().uuid() : z.string().uuid().optional());

const nullableUUID = z.preprocess((val) => {
  if (val === '' || val === undefined) return undefined;
  return val;
}, z.string().uuid().nullable().optional());

export const createSaleSchema = z.object({
  clientId: robustUUID(true),
  statusId: robustUUID(true),
  paymentMethodId: robustUUID(false),
  costCenterId: nullableUUID,
  // Veículo que fez a entrega (abre o Frete da DRE por veículo). null = sem veículo
  freightVehicleId: nullableUUID,
  // Chave de idempotência: retry do mesmo formulário não duplica o pedido
  clientRequestId: z.string().uuid().optional(),
  // Sem z.coerce.date(): ele converteria "YYYY-MM-DD" em 00:00 UTC (= dia anterior no
  // fuso do Brasil). A string crua chega ao parseDateInput, que ancora no meio-dia UTC.
  date: z.string().or(z.date()).optional(),
  discount: robustNumber().optional().default(0),
  freight: robustNumber().optional().default(0),
  /// Parte do total quitada com crédito em conta do cliente (Regras 4 e 5).
  /// Ausente numa edição = manter o crédito que o pedido já usa.
  creditUsed: optionalMoney(z.number().min(0, 'O crédito utilizado não pode ser negativo')),
  installments: z.array(z.object({
    paymentMethodId: robustUUID(true),
    amount: robustNumber(),
    dueDate: z.string().or(z.date()),
    chequeNumber: z.string().optional(),
    chequeOwner: z.string().optional(),
    chequeDueDate: z.string().or(z.date()).optional(),
    chequeCustomerId: robustUUID(false),
    chequeHistory: z.string().optional(),
  })).optional(),
  items: z.array(z.object({
    productId: robustUUID(true),
    quantity: robustNumber(z.number().int().positive()),
    unitPrice: robustNumber(),
    discount: robustNumber().optional().default(0),
  })).min(1, 'O pedido deve ter pelo menos um item'),
  // Campos de cheque (passados para o financeiro, mas não salvos na Venda)
  chequeNumber: z.string().optional(),
  chequeOwner: z.string().optional(),
  chequeDueDate: z.string().or(z.date()).optional(),
  chequeCustomerId: robustUUID(false),
});

export const updateSaleStatusSchema = z.object({
  statusId: z.string().uuid().optional(),
  status: z.string().optional(),
}).refine(data => data.statusId || data.status, {
  message: "É obrigatório fornecer statusId ou status"
});

/** Corpo opcional de POST /sales/:id/generate-receivables — parcelas da tela; se omitir, usa o JSON salvo no pedido */
export const generateReceivablesSchema = z.object({
  installments: z.array(z.object({
    paymentMethodId: robustUUID(true),
    amount: robustNumber(),
    dueDate: z.string().or(z.date()),
    chequeNumber: z.string().optional(),
    chequeOwner: z.string().optional(),
    chequeDueDate: z.string().or(z.date()).optional(),
    chequeCustomerId: robustUUID(false),
    chequeHistory: z.string().optional(),
  })).optional(),
});
