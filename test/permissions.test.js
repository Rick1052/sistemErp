import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAccess, accessHas, accessCanViewTotals, serializeAccess } from '../src/modules/permissions/access.js';
import { ALL_PERMISSIONS, normalizePermissions } from '../src/modules/permissions/permissions.catalog.js';
import { maskTotals } from '../src/middleware/mask.totals.js';

/** Executa a cadeia do maskTotals e devolve o corpo que chegaria ao cliente */
function respond(access, paths, body) {
  let sent;
  const req = { access };
  const res = { json: (payload) => { sent = payload; return payload; } };

  maskTotals(paths)(req, res, () => {});
  res.json(body);

  return sent;
}

test('ADMIN ignora o perfil de acesso gravado', () => {
  const access = buildAccess('ADMIN', { permissions: [], canViewTotals: false });

  assert.equal(accessHas(access, 'receivables.pay'), true);
  assert.equal(accessCanViewTotals(access), true);
});

test('usuário sem perfil configurado mantém o acesso completo de antes', () => {
  const access = buildAccess('USER', null);

  assert.equal(accessHas(access, 'receivables.pay'), true);
  assert.equal(serializeAccess(access).permissions.length, ALL_PERMISSIONS.length);
});

test('usuário com perfil só acessa o que está na lista', () => {
  const access = buildAccess('USER', { permissions: ['sales.view', 'clients.view'], canViewTotals: false });

  assert.equal(accessHas(access, 'sales.view'), true);
  assert.equal(accessHas(access, 'receivables.view'), false);
  assert.equal(accessCanViewTotals(access), false);
});

test('ação de escrita concede o acesso de leitura do mesmo item', () => {
  assert.deepEqual(normalizePermissions(['receivables.pay']), ['receivables.view', 'receivables.pay']);
});

test('chaves desconhecidas são descartadas', () => {
  assert.deepEqual(normalizePermissions(['nao.existe', 42, null]), []);
});

test('consolidações somem para quem só pode ver valor individual', () => {
  const access = buildAccess('USER', { permissions: ['receivables.view'], canViewTotals: false });
  const body = { data: [{ id: 1, amount: 10 }], summary: { total: 99 }, totals: { revenue: 5 } };

  assert.deepEqual(respond(access, ['summary', 'totals'], body), { data: [{ id: 1, amount: 10 }] });
});

test('mascarar não altera o objeto original — ele pode estar no cache da empresa', () => {
  const access = buildAccess('USER', { permissions: [], canViewTotals: false });
  const cached = { summary: { total: 99 } };

  respond(access, ['summary'], cached);

  assert.deepEqual(cached.summary, { total: 99 });
});

test('curinga percorre arrays, inclusive em caminhos aninhados', () => {
  const access = buildAccess('USER', { permissions: [], canViewTotals: false });

  assert.deepEqual(
    respond(access, ['*.currentBalance'], [{ name: 'Caixa', currentBalance: 500 }]),
    [{ name: 'Caixa' }],
  );

  assert.deepEqual(
    respond(access, ['finalBalance', 'transactions.*.balanceAfter'], {
      transactions: [{ id: 1, amount: 3, balanceAfter: 80 }],
      finalBalance: 80,
    }),
    { transactions: [{ id: 1, amount: 3 }] },
  );
});

test('quem pode ver totais recebe a resposta intacta', () => {
  const access = buildAccess('USER', null);

  assert.deepEqual(respond(access, ['summary'], { summary: { total: 1 } }), { summary: { total: 1 } });
});
