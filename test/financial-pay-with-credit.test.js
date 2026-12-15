import assert from 'node:assert/strict';
import test from 'node:test';

// Banco simulado em memória: só o necessário para pay()/reverse() com crédito em conta.
process.env.NODE_ENV = 'production';
process.env.DATABASE_URL ||= 'postgresql://user:pass@localhost:5432/fake';

const { default: prisma } = await import('../src/database/prisma.js');
const { financialRecordService } = await import('../src/modules/financial/financialRecord.service.js');

function createFakeDb({ creditBalance = 0, recordAmount = 100, bankBalance = 1000 } = {}) {
  const state = {
    client: { id: 'cli-1', companyId: 'co-1', creditBalance },
    bank: { id: 'bank-1', companyId: 'co-1', currentBalance: bankBalance },
    method: { id: 'pm-1', companyId: 'co-1' },
    record: {
      id: 'rec-1', cod: 7, companyId: 'co-1', type: 'RECEIVABLE', status: 'PENDING',
      amount: recordAmount, paidAmount: 0, clientId: 'cli-1', saleId: null, sale: null,
      description: 'Venda #7', bankAccountId: 'bank-1', paymentMethodId: 'pm-1',
    },
    payments: [],
    bankTransactions: [],
    credits: [],
    seq: 0,
  };

  const tx = {
    financialRecord: {
      findFirst: async () => ({ ...state.record, payments: state.payments.map((p) => ({ ...p })) }),
      update: async ({ data }) => Object.assign(state.record, data),
    },
    bankAccount: {
      findFirst: async ({ where }) => (where.id === state.bank.id ? state.bank : null),
      update: async ({ data }) => Object.assign(state.bank, data),
    },
    paymentMethod: { findFirst: async ({ where }) => (where.id === state.method.id ? state.method : null) },
    financialRecordPayment: {
      create: async ({ data }) => {
        const p = { id: `pay-${state.payments.length + 1}`, ...data };
        state.payments.push(p);
        return p;
      },
      delete: async ({ where }) => { state.payments = state.payments.filter((p) => p.id !== where.id); },
    },
    bankTransaction: {
      create: async ({ data }) => { state.bankTransactions.push(data); return data; },
      deleteMany: async ({ where }) => {
        state.bankTransactions = state.bankTransactions.filter((t) => t.financialRecordPaymentId !== where.financialRecordPaymentId);
      },
    },
    client: { findFirst: async () => ({ creditBalance: state.client.creditBalance }) },
    clientCredit: {
      create: async ({ data }) => { state.credits.push(data); return data; },
      updateMany: async () => ({ count: 0 }),
    },
    companySequence: { upsert: async () => ({ clientCreditSeq: ++state.seq }) },
    // UPDATE condicional do saldo do cliente
    $queryRaw: async (_strings, delta) => {
      const next = Math.round((state.client.creditBalance + Number(delta)) * 100) / 100;
      if (next < 0) return [];
      state.client.creditBalance = next;
      return [{ creditBalance: next }];
    },
  };

  return { state, tx };
}

function useDb(db) {
  prisma.$transaction = async (fn) => fn(db.tx);
}

const base = { bankAccountId: 'bank-1', paymentMethodId: 'pm-1', paymentDate: '2026-12-15' };

test('baixa total só com crédito: consome saldo, quita título e não mexe no banco', async () => {
  const db = createFakeDb({ creditBalance: 150, recordAmount: 100 });
  useDb(db);

  const result = await financialRecordService.pay('co-1', 'rec-1', { ...base, creditAmount: 100 });

  assert.equal(result.status, 'PAID');
  assert.equal(result.creditUsed, 100);
  assert.equal(db.state.client.creditBalance, 50);
  assert.equal(db.state.bank.currentBalance, 1000);
  assert.equal(db.state.bankTransactions.length, 0);
  assert.equal(db.state.payments[0].amount, 100);
  assert.equal(db.state.payments[0].creditUsed, 100);
  assert.equal(db.state.credits[0].type, 'USAGE');
  assert.equal(db.state.credits[0].amount, -100);
  assert.equal(db.state.credits[0].financialRecordPaymentId, 'pay-1');
});

test('baixa mista: crédito + dinheiro, banco recebe só o dinheiro', async () => {
  const db = createFakeDb({ creditBalance: 30, recordAmount: 100 });
  useDb(db);

  // Sem amountPaid: o dinheiro cobre o que o crédito não cobriu
  const result = await financialRecordService.pay('co-1', 'rec-1', { ...base, creditAmount: 30 });

  assert.equal(result.status, 'PAID');
  assert.equal(db.state.client.creditBalance, 0);
  assert.equal(db.state.bank.currentBalance, 1070);
  assert.equal(db.state.bankTransactions[0].amount, 70);
});

test('crédito maior que o saldo do cliente é recusado', async () => {
  const db = createFakeDb({ creditBalance: 10, recordAmount: 100 });
  useDb(db);

  await assert.rejects(
    financialRecordService.pay('co-1', 'rec-1', { ...base, creditAmount: 50 }),
    /Saldo de crédito insuficiente/,
  );
});

test('crédito maior que o saldo em aberto do título é recusado', async () => {
  const db = createFakeDb({ creditBalance: 500, recordAmount: 100 });
  useDb(db);

  await assert.rejects(
    financialRecordService.pay('co-1', 'rec-1', { ...base, creditAmount: 150 }),
    /não pode ser maior que o saldo em aberto/,
  );
});

test('título a pagar não aceita crédito de cliente', async () => {
  const db = createFakeDb({ creditBalance: 500 });
  db.state.record.type = 'PAYABLE';
  useDb(db);

  await assert.rejects(
    financialRecordService.pay('co-1', 'rec-1', { ...base, creditAmount: 10 }),
    /só pode ser usado na baixa de contas a receber/,
  );
});

test('estorno devolve o crédito usado ao cliente e só tira do banco o dinheiro', async () => {
  const db = createFakeDb({ creditBalance: 40, recordAmount: 100 });
  useDb(db);

  await financialRecordService.pay('co-1', 'rec-1', { ...base, creditAmount: 40 });
  assert.equal(db.state.client.creditBalance, 0);
  assert.equal(db.state.bank.currentBalance, 1060);

  const reversed = await financialRecordService.reverse('co-1', 'rec-1', null, 'user-1');

  assert.equal(reversed.status, 'PENDING');
  assert.equal(db.state.client.creditBalance, 40);
  assert.equal(db.state.bank.currentBalance, 1000);
  assert.equal(db.state.payments.length, 0);
});

test('baixa sem crédito continua igual (dinheiro a maior vira crédito)', async () => {
  const db = createFakeDb({ creditBalance: 0, recordAmount: 100 });
  useDb(db);

  const result = await financialRecordService.pay('co-1', 'rec-1', { ...base, amountPaid: 120 });

  assert.equal(result.status, 'PAID');
  assert.equal(result.creditGenerated, 20);
  assert.equal(db.state.client.creditBalance, 20);
  assert.equal(db.state.bank.currentBalance, 1120);
});
