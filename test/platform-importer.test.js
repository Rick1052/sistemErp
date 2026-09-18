import assert from 'node:assert/strict';
import test from 'node:test';
import {
  importExternalOrder,
  recalculateSaleFees,
  attachPendingOrder,
  detachOrder,
} from '../src/modules/apps/sync/orderImporter.js';

/** Client de Prisma em memória, suficiente para o caminho do importador */
function fakeClient({ links = [] } = {}) {
  const rows = links.map((l) => ({ ...l }));
  let seq = rows.length;
  const saleUpdates = [];

  return {
    rows,
    saleUpdates,
    salePlatformOrder: {
      findUnique: async ({ where }) => {
        const key = where.companyId_appKey_externalId;
        return (
          rows.find(
            (r) =>
              r.companyId === key.companyId &&
              r.appKey === key.appKey &&
              r.externalId === key.externalId
          ) || null
        );
      },
      findFirst: async ({ where }) =>
        rows.find((r) =>
          Object.entries(where).every(([k, v]) => (v === null ? r[k] == null : r[k] === v))
        ) || null,
      findMany: async ({ where, select }) => {
        const matched = rows.filter((r) => {
          if (where.companyId && r.companyId !== where.companyId) return false;
          if (where.saleId !== undefined) {
            if (where.saleId === null && r.saleId != null) return false;
            if (typeof where.saleId === 'string' && r.saleId !== where.saleId) return false;
            if (where.saleId?.in && !where.saleId.in.includes(r.saleId)) return false;
          }
          if (where.customerEmail && r.customerEmail !== where.customerEmail) return false;
          if (where.appKey?.not && r.appKey === where.appKey.not) return false;
          if (typeof where.appKey === 'string' && r.appKey !== where.appKey) return false;
          if (where.paidAt?.gte && new Date(r.paidAt) < where.paidAt.gte) return false;
          if (where.paidAt?.lte && new Date(r.paidAt) > where.paidAt.lte) return false;
          return true;
        });
        return select?.saleId ? matched.map((r) => ({ saleId: r.saleId })) : matched;
      },
      create: async ({ data }) => {
        const row = { id: `link-${++seq}`, ...data };
        rows.push(row);
        return row;
      },
      update: async ({ where, data }) => {
        const row = rows.find((r) => r.id === where.id);
        Object.assign(row, data);
        return row;
      },
    },
    sale: {
      update: async ({ where, data }) => {
        saleUpdates.push({ saleId: where.id, ...data });
        return { id: where.id, ...data };
      },
    },
  };
}

const yampiSettings = { feeBase: 'total', feePercent: 2.5, feeFixed: 0 };

const yampiRaw = {
  id: 987,
  number: 1042,
  value_total: 249.9,
  value_products: 229.9,
  status: { data: { alias: 'paid' } },
  customer: { data: { email: 'cliente@loja.com' } },
  updated_at: { date: '2026-09-09 12:00:00' },
};

test('pedido pago sem venda correspondente fica pendente com o custo calculado', async () => {
  const client = fakeClient();
  const result = await importExternalOrder(client, 'company-a', 'yampi', yampiRaw, yampiSettings);

  assert.equal(result.action, 'pending');
  assert.equal(result.link.saleId, null);
  assert.equal(result.link.feeAmount, 6.25);
  assert.equal(result.link.customerEmail, 'cliente@loja.com');
  // Sem venda vinculada, nada é escrito no pedido
  assert.equal(client.saleUpdates.length, 0);
});

test('pedido não pago não gera custo nem vínculo', async () => {
  const client = fakeClient();
  const result = await importExternalOrder(
    client,
    'company-a',
    'yampi',
    { ...yampiRaw, status: { data: { alias: 'pending' } }, authorized: false },
    yampiSettings
  );

  assert.equal(result.action, 'skipped-unpaid');
  assert.equal(client.rows.length, 0);
});

test('reimportar o mesmo pedido não duplica nem recobra a taxa', async () => {
  const client = fakeClient();
  await importExternalOrder(client, 'company-a', 'yampi', yampiRaw, yampiSettings);
  const second = await importExternalOrder(client, 'company-a', 'yampi', yampiRaw, yampiSettings);

  assert.equal(second.action, 'skip');
  assert.equal(client.rows.length, 1);
});

test('pedido que já existe pela Shopify casa e soma as duas taxas no pedido', async () => {
  const client = fakeClient({
    links: [
      {
        id: 'link-shopify',
        companyId: 'company-a',
        saleId: 'sale-1',
        appKey: 'shopify',
        externalId: '450789469',
        customerEmail: 'cliente@loja.com',
        baseAmount: 249.9,
        feeAmount: 5,
        paidAt: new Date('2026-09-09T12:00:00Z'),
      },
    ],
  });

  const result = await importExternalOrder(client, 'company-a', 'yampi', yampiRaw, yampiSettings);

  assert.equal(result.action, 'attached');
  assert.equal(result.link.saleId, 'sale-1');
  // Shopify 2% (5,00) + Yampi 2,5% (6,25)
  assert.deepEqual(client.saleUpdates.at(-1), { saleId: 'sale-1', platformFeeTotal: 11.25 });
});

test('recalcular do zero não duplica a taxa em reprocessamento', async () => {
  const client = fakeClient({
    links: [
      { id: 'a', companyId: 'company-a', saleId: 'sale-1', appKey: 'shopify', feeAmount: 5 },
      { id: 'b', companyId: 'company-a', saleId: 'sale-1', appKey: 'yampi', feeAmount: 6.25 },
    ],
  });

  assert.equal(await recalculateSaleFees(client, 'company-a', 'sale-1'), 11.25);
  assert.equal(await recalculateSaleFees(client, 'company-a', 'sale-1'), 11.25);
});

test('vincula manualmente um pendente e soma a taxa na venda', async () => {
  const client = fakeClient({
    links: [
      {
        id: 'pendente',
        companyId: 'company-a',
        saleId: null,
        appKey: 'appmax',
        externalId: '77',
        feeAmount: 3.5,
      },
    ],
  });

  const result = await attachPendingOrder(client, 'company-a', 'pendente', 'sale-9');
  assert.equal(result.ok, true);
  assert.equal(result.platformFeeTotal, 3.5);
});

test('recusa vincular quando a venda já tem um pedido daquela plataforma', async () => {
  const client = fakeClient({
    links: [
      { id: 'pendente', companyId: 'company-a', saleId: null, appKey: 'appmax', feeAmount: 3.5 },
      { id: 'existente', companyId: 'company-a', saleId: 'sale-9', appKey: 'appmax', feeAmount: 2 },
    ],
  });

  const result = await attachPendingOrder(client, 'company-a', 'pendente', 'sale-9');
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'platform-already-on-sale');
});

test('desvincular devolve o pedido à fila e reduz a taxa da venda', async () => {
  const client = fakeClient({
    links: [
      { id: 'a', companyId: 'company-a', saleId: 'sale-1', appKey: 'shopify', feeAmount: 5 },
      { id: 'b', companyId: 'company-a', saleId: 'sale-1', appKey: 'yampi', feeAmount: 6.25 },
    ],
  });

  const result = await detachOrder(client, 'company-a', 'b');
  assert.equal(result.ok, true);
  assert.equal(result.platformFeeTotal, 5);
});

test('não vincula um pedido de outra empresa', async () => {
  const client = fakeClient({
    links: [{ id: 'x', companyId: 'company-b', saleId: null, appKey: 'yampi', feeAmount: 1 }],
  });

  const result = await attachPendingOrder(client, 'company-a', 'x', 'sale-1');
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'not-found');
});
