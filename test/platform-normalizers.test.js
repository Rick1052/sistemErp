import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeShopifyOrder,
  normalizeYampiOrder,
  normalizeAppmaxOrder,
  normalizeOrder,
  resolveFeeBase,
} from '../src/modules/apps/sync/normalizers.js';
import { computePlatformFee, feeRuleFromSettings } from '../src/modules/apps/sync/platformFee.js';
import { parseShopifyNextPageInfo } from '../src/modules/apps/sync/platformClients.js';

test('normaliza pedido da Shopify (valores em reais como string)', () => {
  const normalized = normalizeShopifyOrder({
    id: 450789469,
    name: '#1001',
    order_number: 1001,
    financial_status: 'paid',
    email: 'Cliente@Loja.com',
    customer: { first_name: 'Ana', last_name: 'Souza' },
    total_price: '249.90',
    subtotal_price: '229.90',
    total_discounts: '10.00',
    total_shipping_price_set: { shop_money: { amount: '20.00' } },
    processed_at: '2026-09-09T12:00:00-03:00',
  });

  assert.equal(normalized.appKey, 'shopify');
  assert.equal(normalized.externalId, '450789469');
  assert.equal(normalized.externalNumber, '#1001');
  assert.equal(normalized.customerEmail, 'Cliente@Loja.com');
  assert.equal(normalized.customerName, 'Ana Souza');
  assert.equal(normalized.totalAmount, 249.9);
  assert.equal(normalized.productsAmount, 229.9);
  assert.equal(normalized.shippingAmount, 20);
  assert.equal(normalized.isPaid, true);
  assert.equal(normalized.paidAt.toISOString(), '2026-09-09T15:00:00.000Z');
});

test('pedido não pago da Shopify não conta como pago', () => {
  assert.equal(normalizeShopifyOrder({ id: 1, financial_status: 'pending' }).isPaid, false);
  assert.equal(normalizeShopifyOrder({ id: 1, financial_status: 'voided' }).isPaid, false);
});

test('normaliza pedido da Yampi com includes encapsulados em data', () => {
  const normalized = normalizeYampiOrder({
    id: 987,
    number: 1042,
    value_total: 249.9,
    value_products: 229.9,
    value_shipment: 20,
    value_discount: 0,
    customer: { data: { email: 'cliente@loja.com', name: 'Ana Souza', cpf: '12345678900' } },
    status: { data: { alias: 'paid', name: 'Pago' } },
    created_at: { date: '2026-09-09 12:00:00', timezone_type: 3, timezone: 'UTC' },
    updated_at: { date: '2026-09-09 12:30:00', timezone_type: 3, timezone: 'UTC' },
  });

  assert.equal(normalized.appKey, 'yampi');
  assert.equal(normalized.externalId, '987');
  assert.equal(normalized.externalNumber, '1042');
  assert.equal(normalized.customerEmail, 'cliente@loja.com');
  assert.equal(normalized.customerDocument, '12345678900');
  assert.equal(normalized.totalAmount, 249.9);
  assert.equal(normalized.isPaid, true);
  assert.equal(normalized.paidAt.toISOString(), '2026-09-09T12:30:00.000Z');
});

test('aceita includes da Yampi sem o envelope data', () => {
  const normalized = normalizeYampiOrder({
    id: 1,
    value_total: 10,
    customer: { email: 'a@b.com' },
    status: { alias: 'pending' },
    authorized: true,
  });
  assert.equal(normalized.customerEmail, 'a@b.com');
  // authorized sozinho já marca como pago, mesmo com status pendente
  assert.equal(normalized.isPaid, true);
});

test('normaliza pedido da Appmax convertendo centavos para reais', () => {
  const normalized = normalizeAppmaxOrder({
    order: {
      id: 123456,
      status: 'approved',
      total_paid: 24990,
      amounts: { sub_total: 22990, shipping_value: 2000, discount: 0, installment_fee: 0 },
      created_at: '2026-09-09T12:00:00Z',
    },
    customer: { id: 9, name: 'Ana Souza', email: 'cliente@loja.com', document_number: '12345678900' },
    payment: { method: 'credit_card', installments: 3, paid_at: '2026-09-09T12:01:00Z' },
  });

  assert.equal(normalized.appKey, 'appmax');
  assert.equal(normalized.externalId, '123456');
  assert.equal(normalized.totalAmount, 249.9);
  assert.equal(normalized.productsAmount, 229.9);
  assert.equal(normalized.shippingAmount, 20);
  assert.equal(normalized.isPaid, true);
  assert.equal(normalized.paidAt.toISOString(), '2026-09-09T12:01:00.000Z');
});

test('aceita o webhook da Appmax, que envelopa o pedido em data', () => {
  const normalized = normalizeAppmaxOrder({
    event: 'OrderApproved',
    data: {
      order: { id: 77, status: 'approved', total_paid: 5000, amounts: {} },
      customer: { email: 'x@y.com' },
      payment: { paid_at: '2026-09-09T10:00:00Z' },
    },
  });
  assert.equal(normalized.externalId, '77');
  assert.equal(normalized.totalAmount, 50);
  assert.equal(normalized.isPaid, true);
});

test('pedido pendente da Appmax não conta como pago', () => {
  const normalized = normalizeAppmaxOrder({
    order: { id: 1, status: 'pending', total_paid: 0, amounts: {} },
    customer: {},
    payment: {},
  });
  assert.equal(normalized.isPaid, false);
});

test('normalizeOrder despacha pela chave do app e recusa app desconhecido', () => {
  assert.equal(normalizeOrder('shopify', { id: 1, total_price: '5.00' }).totalAmount, 5);
  assert.throws(() => normalizeOrder('nuvemshop', {}), /normalizador/);
});

test('base de cálculo respeita a configuração do app', () => {
  const normalized = { totalAmount: 249.9, productsAmount: 229.9 };
  assert.equal(resolveFeeBase(normalized, { feeBase: 'total' }), 249.9);
  assert.equal(resolveFeeBase(normalized, { feeBase: 'products' }), 229.9);
  assert.equal(resolveFeeBase(normalized, {}), 249.9);
});

test('ponta a ponta: pedido Yampi de R$ 249,90 no plano Basic custa R$ 6,25', () => {
  const normalized = normalizeYampiOrder({
    id: 1,
    value_total: 249.9,
    value_products: 229.9,
    status: { alias: 'paid' },
    customer: { email: 'a@b.com' },
  });

  const settings = { feeBase: 'total', feePercent: 2.5, feeFixed: 0 };
  const fee = computePlatformFee(resolveFeeBase(normalized, settings), feeRuleFromSettings(settings));

  assert.equal(fee.feeAmount, 6.25);
});

test('ponta a ponta: mesmo pedido pela Shopify no plano Basic custa 2% do total', () => {
  const normalized = normalizeShopifyOrder({
    id: 1,
    financial_status: 'paid',
    total_price: '249.90',
    subtotal_price: '229.90',
  });

  const settings = { feeBase: 'total', gatewayFeePercent: 2 };
  const fee = computePlatformFee(resolveFeeBase(normalized, settings), feeRuleFromSettings(settings));

  assert.equal(fee.feeAmount, 5);
});

test('lê o cursor de próxima página do header Link da Shopify', () => {
  const link =
    '<https://loja.myshopify.com/admin/api/2024-10/orders.json?page_info=abc123&limit=100>; rel="next"';
  assert.equal(parseShopifyNextPageInfo(link), 'abc123');
  assert.equal(parseShopifyNextPageInfo('<...>; rel="previous"'), null);
  assert.equal(parseShopifyNextPageInfo(null), null);
});
