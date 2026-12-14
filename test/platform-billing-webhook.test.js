import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveChargeUpdate } from '../src/modules/platformBilling/platformBilling.service.js';

test('PAYMENT_RECEIVED marca como pago com a data do pagamento', () => {
  const u = resolveChargeUpdate('PAYMENT_RECEIVED', { status: 'RECEIVED', paymentDate: '2026-11-18' });
  assert.equal(u.status, 'RECEIVED');
  assert.equal(u.paidAt.toISOString(), '2026-11-18T12:00:00.000Z');
});

test('status pago no payload conta como pago mesmo em outro evento', () => {
  const u = resolveChargeUpdate('PAYMENT_UPDATED', { status: 'CONFIRMED', confirmedDate: '2026-11-20' });
  assert.ok(u.paidAt);
});

test('leitura direta da API (sem evento) com RECEIVED_IN_CASH marca pago', () => {
  const u = resolveChargeUpdate(null, { status: 'RECEIVED_IN_CASH', clientPaymentDate: '2026-11-19' });
  assert.equal(u.paidAt.toISOString(), '2026-11-19T12:00:00.000Z');
});

test('PAYMENT_OVERDUE atrasado não desfaz uma cobrança já paga', () => {
  const paidAt = new Date('2026-11-18T12:00:00Z');
  const u = resolveChargeUpdate('PAYMENT_OVERDUE', { status: 'OVERDUE' }, { paidAt });
  assert.deepEqual(u, {});
});

test('estorno remove o pagamento', () => {
  const u = resolveChargeUpdate('PAYMENT_REFUNDED', { status: 'REFUNDED' }, { paidAt: new Date() });
  assert.equal(u.status, 'REFUNDED');
  assert.equal(u.paidAt, null);
});

test('cobrança excluída vira DELETED', () => {
  const u = resolveChargeUpdate('PAYMENT_UPDATED', { status: 'PENDING', deleted: true });
  assert.equal(u.status, 'DELETED');
  assert.equal(u.paidAt, undefined);
});
