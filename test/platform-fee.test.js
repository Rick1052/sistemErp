import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computePlatformFee,
  feeRuleFromSettings,
  sumPlatformFees,
  toCents,
} from '../src/modules/apps/sync/platformFee.js';
import { normalizeEmail, matchWindow, resolveExternalOrder } from '../src/modules/apps/sync/orderMatcher.js';

test('calcula percentual + fixo arredondando em centavos', () => {
  // Yampi plano Basic: 2,5% sobre um pedido de R$ 249,90
  assert.deepEqual(computePlatformFee(249.9, { feePercent: 2.5 }), {
    baseAmount: 249.9,
    feePercent: 2.5,
    feeFixed: 0,
    feeAmount: 6.25,
  });

  // Shopify Basic com checkout externo: 2% + custo fixo negociado
  assert.deepEqual(computePlatformFee(100, { feePercent: 2, feeFixed: 0.39 }), {
    baseAmount: 100,
    feePercent: 2,
    feeFixed: 0.39,
    feeAmount: 2.39,
  });
});

test('não acumula erro de float somando muitos pedidos', () => {
  // 0,1 + 0,2 em float dá 0.30000000000000004; em centavos não
  const fees = Array.from({ length: 3 }, () => computePlatformFee(10.1, { feePercent: 1 }));
  assert.equal(sumPlatformFees(fees), 0.3);
});

test('aceita Decimal do Prisma (string) como base', () => {
  const fee = computePlatformFee('1000.00', { feePercent: 1.5 });
  assert.equal(fee.feeAmount, 15);
});

test('nunca devolve custo negativo e rejeita percentual inválido', () => {
  assert.equal(computePlatformFee(100, { feePercent: 0, feeFixed: -50 }).feeAmount, 0);
  assert.throws(() => computePlatformFee(100, { feePercent: -1 }), /feePercent/);
});

test('lê a regra de custo tanto de feePercent quanto do gatewayFeePercent da Shopify', () => {
  assert.deepEqual(feeRuleFromSettings({ feePercent: 2.5, feeFixed: 1 }), {
    feePercent: 2.5,
    feeFixed: 1,
  });
  assert.deepEqual(feeRuleFromSettings({ gatewayFeePercent: 2 }), { feePercent: 2, feeFixed: 0 });
  assert.deepEqual(feeRuleFromSettings({}), { feePercent: 0, feeFixed: 0 });
});

test('toCents arredonda meio centavo para cima e tolera valor ausente', () => {
  assert.equal(toCents(10.005), 1001);
  assert.equal(toCents(null), 0);
  assert.equal(toCents('abc'), 0);
});

test('normaliza e-mail para o casamento entre plataformas', () => {
  assert.equal(normalizeEmail('  Cliente@Loja.COM '), 'cliente@loja.com');
  assert.equal(normalizeEmail(''), null);
  assert.equal(normalizeEmail(undefined), null);
});

test('janela de casamento cobre o mesmo intervalo antes e depois do pagamento', () => {
  const { from, to } = matchWindow('2026-09-09T12:00:00Z', 24);
  assert.equal(from.toISOString(), '2026-09-08T12:00:00.000Z');
  assert.equal(to.toISOString(), '2026-09-10T12:00:00.000Z');
});

// --- casamento -------------------------------------------------------------

function fakeClient({ unique = null, candidates = [], linked = [] } = {}) {
  return {
    salePlatformOrder: {
      findUnique: async () => unique,
      findMany: async ({ select }) => (select?.saleId ? linked : candidates),
    },
  };
}

const yampiOrder = {
  appKey: 'yampi',
  externalId: '555',
  customerEmail: 'Cliente@Loja.com',
  baseAmount: 249.9,
  paidAt: '2026-09-09T12:00:00Z',
};

test('pula um pedido que já foi importado da mesma plataforma', async () => {
  const client = fakeClient({ unique: { id: 'link-1' } });
  const result = await resolveExternalOrder(client, 'company-a', yampiOrder);
  assert.equal(result.action, 'skip');
  assert.equal(result.link.id, 'link-1');
});

test('cria venda quando o pedido externo não tem e-mail para casar', async () => {
  const client = fakeClient();
  const result = await resolveExternalOrder(client, 'company-a', {
    ...yampiOrder,
    customerEmail: null,
  });
  assert.equal(result.action, 'create');
});

test('casa com a venda criada por outra plataforma e só soma a taxa', async () => {
  const client = fakeClient({
    candidates: [
      {
        saleId: 'sale-1',
        appKey: 'shopify',
        baseAmount: 249.9,
        paidAt: '2026-09-09T12:05:00Z',
      },
    ],
  });

  const result = await resolveExternalOrder(client, 'company-a', yampiOrder);
  assert.equal(result.action, 'attach');
  assert.equal(result.saleId, 'sale-1');
});

test('tolera centavos de diferença entre os totais das plataformas', async () => {
  const client = fakeClient({
    candidates: [{ saleId: 'sale-1', appKey: 'shopify', baseAmount: 249.93, paidAt: yampiOrder.paidAt }],
  });
  assert.equal((await resolveExternalOrder(client, 'company-a', yampiOrder)).action, 'attach');
});

test('não casa quando o valor diverge além da tolerância', async () => {
  const client = fakeClient({
    candidates: [{ saleId: 'sale-1', appKey: 'shopify', baseAmount: 300, paidAt: yampiOrder.paidAt }],
  });
  assert.equal((await resolveExternalOrder(client, 'company-a', yampiOrder)).action, 'create');
});

test('não cobra a mesma plataforma duas vezes na mesma venda', async () => {
  // A venda candidata já tem um pedido da Yampi vinculado: são dois pedidos distintos
  const client = fakeClient({
    candidates: [{ saleId: 'sale-1', appKey: 'shopify', baseAmount: 249.9, paidAt: yampiOrder.paidAt }],
    linked: [{ saleId: 'sale-1' }],
  });
  assert.equal((await resolveExternalOrder(client, 'company-a', yampiOrder)).action, 'create');
});

test('escolhe o candidato mais próximo no tempo quando há mais de um', async () => {
  const client = fakeClient({
    candidates: [
      { saleId: 'sale-longe', appKey: 'shopify', baseAmount: 249.9, paidAt: '2026-09-09T20:00:00Z' },
      { saleId: 'sale-perto', appKey: 'shopify', baseAmount: 249.9, paidAt: '2026-09-09T12:02:00Z' },
    ],
  });

  const result = await resolveExternalOrder(client, 'company-a', yampiOrder);
  assert.equal(result.action, 'attach');
  assert.equal(result.saleId, 'sale-perto');
});

test('marca como ambíguo dois pedidos idênticos do mesmo cliente no mesmo instante', async () => {
  const client = fakeClient({
    candidates: [
      { saleId: 'sale-a', appKey: 'shopify', baseAmount: 249.9, paidAt: yampiOrder.paidAt },
      { saleId: 'sale-b', appKey: 'shopify', baseAmount: 249.9, paidAt: yampiOrder.paidAt },
    ],
  });

  const result = await resolveExternalOrder(client, 'company-a', yampiOrder);
  assert.equal(result.action, 'ambiguous');
  assert.equal(result.candidates.length, 2);
});
