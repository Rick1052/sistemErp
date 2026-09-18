import { fromCents } from './platformFee.js';

/**
 * Converte o pedido de cada plataforma para um formato único, que é o que o
 * importador e o casamento de pedidos enxergam.
 *
 * As três representam dinheiro de jeitos diferentes: a Shopify manda string em
 * reais ("249.90"), a Yampi manda float em reais e a Appmax manda inteiro em
 * centavos (1500 = R$ 15,00). A conversão fica toda aqui.
 */

function toAmount(value) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
}

/** Yampi devolve datas como { date, timezone_type, timezone } */
function yampiDate(value) {
  if (!value) return null;
  if (typeof value === 'string') return new Date(value);
  if (value.date) return new Date(`${value.date.replace(' ', 'T')}Z`);
  return null;
}

/** Includes da Yampi vêm encapsulados em `.data` */
function unwrap(value) {
  if (!value) return null;
  return value.data !== undefined ? value.data : value;
}

const SHOPIFY_PAID_STATUSES = new Set(['paid', 'partially_refunded']);
const YAMPI_PAID_ALIASES = new Set(['paid', 'approved', 'authorized', 'pago', 'aprovado']);
const APPMAX_PAID_STATUSES = new Set(['approved', 'integrated']);

export function normalizeShopifyOrder(order) {
  const totalAmount = toAmount(order.total_price);
  const financialStatus = order.financial_status || null;

  return {
    appKey: 'shopify',
    externalId: String(order.id),
    externalNumber: order.name || (order.order_number != null ? String(order.order_number) : null),
    externalStatus: financialStatus,
    customerEmail: order.email || order.contact_email || order.customer?.email || null,
    customerName:
      [order.customer?.first_name, order.customer?.last_name].filter(Boolean).join(' ') || null,
    customerDocument: null,
    totalAmount,
    productsAmount: toAmount(order.subtotal_price),
    shippingAmount: toAmount(
      order.total_shipping_price_set?.shop_money?.amount ?? order.shipping_lines?.[0]?.price
    ),
    discountAmount: toAmount(order.total_discounts),
    isPaid: SHOPIFY_PAID_STATUSES.has(financialStatus),
    paidAt: order.processed_at ? new Date(order.processed_at) : order.created_at ? new Date(order.created_at) : null,
    raw: order,
  };
}

export function normalizeYampiOrder(order) {
  const status = unwrap(order.status);
  const customer = unwrap(order.customer);
  const statusAlias = (status?.alias || status?.name || '').toLowerCase();

  return {
    appKey: 'yampi',
    externalId: String(order.id),
    externalNumber: order.number != null ? String(order.number) : null,
    externalStatus: status?.alias || status?.name || null,
    customerEmail: customer?.email || null,
    customerName: customer?.name || null,
    customerDocument: customer?.cpf || customer?.cnpj || null,
    totalAmount: toAmount(order.value_total),
    productsAmount: toAmount(order.value_products),
    shippingAmount: toAmount(order.value_shipment),
    discountAmount: toAmount(order.value_discount),
    isPaid: YAMPI_PAID_ALIASES.has(statusAlias) || order.authorized === true,
    paidAt: yampiDate(order.updated_at) || yampiDate(order.created_at),
    raw: order,
  };
}

/**
 * A Appmax aninha o pedido em `order` e manda todos os valores em centavos.
 * Aceita tanto a resposta de GET /v1/orders/{id} quanto o corpo do webhook,
 * que traz o mesmo envelope dentro de `data`.
 */
export function normalizeAppmaxOrder(payload) {
  const envelope = payload?.data ?? payload ?? {};
  const order = envelope.order ?? envelope;
  const customer = envelope.customer ?? order.customer ?? {};
  const payment = envelope.payment ?? order.payment ?? {};
  const amounts = order.amounts ?? {};
  const status = (order.status || '').toLowerCase();

  return {
    appKey: 'appmax',
    externalId: String(order.id),
    externalNumber: order.id != null ? String(order.id) : null,
    externalStatus: order.status || null,
    customerEmail: customer.email || null,
    customerName: customer.name || null,
    customerDocument: customer.document_number || null,
    totalAmount: fromCents(order.total_paid ?? 0),
    productsAmount: fromCents(amounts.sub_total ?? 0),
    shippingAmount: fromCents(amounts.shipping_value ?? 0),
    discountAmount: fromCents(amounts.discount ?? 0),
    isPaid: APPMAX_PAID_STATUSES.has(status) || Boolean(payment.paid_at),
    paidAt: payment.paid_at ? new Date(payment.paid_at) : order.created_at ? new Date(order.created_at) : null,
    raw: payload,
  };
}

export const NORMALIZERS = {
  shopify: normalizeShopifyOrder,
  yampi: normalizeYampiOrder,
  appmax: normalizeAppmaxOrder,
};

export function normalizeOrder(appKey, payload) {
  const normalizer = NORMALIZERS[appKey];
  if (!normalizer) throw new Error(`Sem normalizador para o app ${appKey}`);
  return normalizer(payload);
}

/**
 * Valor sobre o qual a taxa da plataforma incide. Algumas cobram sobre o total
 * do pedido e outras só sobre os produtos, então a base é configurável.
 */
export function resolveFeeBase(normalized, settings = {}) {
  if (settings.feeBase === 'products') return normalized.productsAmount;
  return normalized.totalAmount;
}
