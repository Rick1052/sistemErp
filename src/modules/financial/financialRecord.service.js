import prisma from '../../database/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { createWithSequence } from '../../utils/createWithSequence.js';
import { parseDateInput } from '../../utils/date.js';
import { clientCreditService, round2 } from '../clientCredit/clientCredit.service.js';
import {
  assertCostCenterBelongsToCompany,
  resolveCostCenterScope,
} from '../costCenters/costCenter.service.js';

/** Meio centavo: tolerância nas comparações de valores monetários */
const EPSILON = 0.005;

const formatBRL = (value) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0);

const IMMUTABLE_FIELDS = new Set([
  'id', 'cod', 'companyId', 'createdAt', 'updatedAt',
  // Relações aninhadas nunca são aceitas do payload HTTP. Os respectivos IDs
  // são validados separadamente junto com o companyId autenticado.
  'company', 'bankAccount', 'paymentMethod', 'category', 'costCenter', 'sale',
  'client', 'supplier', 'chequeCustomer', 'transactions', 'payments',
  'creditMovements', 'asaasCharge',
]);

function sanitizeRecordData(data) {
  return Object.fromEntries(Object.entries(data).filter(([key]) => !IMMUTABLE_FIELDS.has(key)));
}

async function assertReference(client, model, companyId, id, label) {
  if (!id) return null;
  const found = await client[model].findFirst({ where: { id, companyId }, select: { id: true } });
  if (!found) throw new AppError(`${label} não pertence à empresa atual`, 400);
  return found;
}

async function assertFinancialReferences(client, companyId, data, { requireActiveCostCenter = true } = {}) {
  await Promise.all([
    assertReference(client, 'bankAccount', companyId, data.bankAccountId, 'Conta bancária'),
    assertReference(client, 'paymentMethod', companyId, data.paymentMethodId, 'Forma de pagamento'),
    assertReference(client, 'financialCategory', companyId, data.categoryId, 'Categoria financeira'),
    assertReference(client, 'client', companyId, data.clientId, 'Cliente'),
    assertReference(client, 'supplier', companyId, data.supplierId, 'Fornecedor'),
    assertReference(client, 'sale', companyId, data.saleId, 'Venda'),
    assertReference(client, 'client', companyId, data.chequeCustomerId, 'Cliente do cheque'),
    assertCostCenterBelongsToCompany(client, companyId, data.costCenterId, {
      requireActive: requireActiveCostCenter,
    }),
  ]);
}

export async function applyDefaultCostCenter(client, companyId, data) {
  const hasExplicitCostCenter = Object.prototype.hasOwnProperty.call(data, 'costCenterId')
    && data.costCenterId !== undefined;
  if (hasExplicitCostCenter || !data.categoryId) return { ...data };

  const category = await client.financialCategory.findFirst({
    where: { id: data.categoryId, companyId },
    select: { defaultCostCenterId: true },
  });
  if (!category) throw new AppError('Categoria financeira não pertence à empresa atual', 400);

  return {
    ...data,
    costCenterId: category.defaultCostCenterId || null,
  };
}

export const financialRecordService = {
  async list(companyId, filters = {}) {
    const { type, status, startDate, endDate, categoryId, bankAccountId, search, costCenterScope } = filters;
    const page = Math.max(1, Number(filters.page ?? 1) || 1);
    const limit = Math.max(1, Math.min(100, Number(filters.limit ?? 25) || 25));
    const skip = (page - 1) * limit;
    const where = { companyId };
    Object.assign(where, await resolveCostCenterScope(prisma, companyId, costCenterScope));

    if (type) where.type = type;
    if (status) {
      const raw = String(status).trim();
      if (raw.includes(',')) {
        const values = raw.split(',').map((v) => v.trim()).filter(Boolean);
        if (values.length === 1) where.status = values[0];
        else if (values.length > 1) where.status = { in: values };
      } else {
        where.status = status;
      }
    }
    if (categoryId) where.categoryId = categoryId;
    if (bankAccountId) where.bankAccountId = bankAccountId;

    if (startDate || endDate) {
      where.dueDate = {};
      if (startDate) {
        const d = parseDateInput(startDate);
        d.setUTCHours(0, 0, 0, 0);
        where.dueDate.gte = d;
      }
      if (endDate) {
        const d = parseDateInput(endDate);
        d.setUTCHours(23, 59, 59, 999);
        where.dueDate.lte = d;
      }
    }

    if (search && String(search).trim()) {
      const s = String(search).trim();
      const onlyDigits = s.replace(/\D/g, '');
      const cod = Number(s);
      const hasCod = Number.isFinite(cod) && !Number.isNaN(cod);

      where.OR = [
        { description: { contains: s, mode: 'insensitive' } },
        { chequeNumber: { contains: s, mode: 'insensitive' } },
        { client: { is: { name: { contains: s, mode: 'insensitive' } } } },
        { supplier: { is: { name: { contains: s, mode: 'insensitive' } } } },
        { client: { is: { document: { contains: onlyDigits || s, mode: 'insensitive' } } } },
        { supplier: { is: { document: { contains: onlyDigits || s, mode: 'insensitive' } } } },
      ];

      if (hasCod) {
        where.OR.push({ cod });
        // procurar pelo número do pedido (venda) também
        where.OR.push({ sale: { is: { cod } } });
      }
    }

    const [total, data] = await Promise.all([
      prisma.financialRecord.count({ where }),
      prisma.financialRecord.findMany({
        where,
        include: {
          bankAccount: { select: { id: true, name: true } },
          paymentMethod: { select: { id: true, name: true } },
          category: { select: { id: true, name: true } },
          costCenter: { select: { id: true, name: true, status: true } },
          sale: { select: { cod: true } },
          client: { select: { id: true, name: true, document: true } },
          supplier: { select: { id: true, name: true, document: true } },
        },
        orderBy: { date: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    return { data, total, page, limit };
  },

  async getById(companyId, id) {
    const record = await prisma.financialRecord.findFirst({
      where: { id, companyId },
      include: {
        bankAccount: true,
        paymentMethod: true,
        category: true,
        costCenter: true,
        transactions: true,
        payments: {
          include: {
            bankAccount: true,
            paymentMethod: true,
          },
          orderBy: { paymentDate: 'desc' },
        },
        client: true,
        supplier: true
      },
    });
    if (!record) throw new AppError('Título financeiro não encontrado', 404);
    return record;
  },

  async create(companyId, data, tx = null) {
    try {
      const client = tx || prisma;
      const payload = await applyDefaultCostCenter(
        client,
        companyId,
        sanitizeRecordData(data),
      );
      if (payload.chequeHistory) {
        const timestamp = new Date().toLocaleString('pt-BR', { 
          day: '2-digit', month: '2-digit', year: 'numeric', 
          hour: '2-digit', minute: '2-digit' 
        });
        payload.chequeHistory = `[${timestamp}] - ${payload.chequeHistory}`;
      }
      await assertFinancialReferences(client, companyId, payload);
      return await createWithSequence('financialRecord', companyId, payload, tx);
    } catch (error) {
      console.error('ERRO AO CRIAR LANÇAMENTO FINANCEIRO:', error);
      throw error;
    }
  },

  /**
   * Cria um título já baixado e movimenta o banco (para pagamentos à vista)
   */
  async createAndPay(companyId, data, txExternal = null) {
    const execute = async (tx) => {
      const { 
        bankAccountId, 
        amount, 
        type, 
        description, 
        paymentMethodId, 
        categoryId, 
        costCenterId,
        saleId, 
        purchaseId, 
        date,
        chequeNumber,
        chequeOwner,
        chequeDueDate,
        chequeCustomerId,
        chequeHistory
      } = data;

      if (!bankAccountId) throw new AppError('Conta bancária é obrigatória para pagamentos imediatos', 400);

      const pDate = parseDateInput(date);
      if (isNaN(pDate.getTime())) throw new AppError('Data inválida', 400);

      // 1. Criar o Título como PAID
      const recordData = {
        type,
        description,
        amount,
        date: pDate,
        dueDate: pDate,
        paymentDate: pDate,
        status: 'PAID',
        paidAmount: amount,
        bankAccountId,
        paymentMethodId,
        categoryId,
        saleId,
        purchaseId,
        chequeNumber,
        chequeOwner,
        chequeDueDate,
        chequeCustomerId,
        chequeHistory
      };
      if (Object.prototype.hasOwnProperty.call(data, 'costCenterId')) {
        recordData.costCenterId = costCenterId;
      }
      const record = await this.create(companyId, recordData, tx);

      // 2. Atualizar Saldo da Conta
      const bankAccount = await tx.bankAccount.findFirst({ where: { id: bankAccountId, companyId } });
      if (!bankAccount) throw new AppError('Conta bancária não encontrada', 404);

      const isRevenue = type === 'RECEIVABLE';
      const balanceChange = isRevenue ? amount : -amount;
      const newBalance = Number(bankAccount.currentBalance) + Number(balanceChange);

      await tx.bankAccount.update({
        where: { id: bankAccountId },
        data: { currentBalance: newBalance },
      });

      // 3. Registrar Transação
      const payment = await tx.financialRecordPayment.create({
        data: {
          companyId,
          financialRecordId: record.id,
          amount,
          paymentDate: pDate,
          bankAccountId,
          paymentMethodId,
          note: 'Pagamento imediato',
        },
      });

      await tx.bankTransaction.create({
        data: {
          companyId,
          bankAccountId,
          financialRecordId: record.id,
          financialRecordPaymentId: payment.id,
          type: isRevenue ? 'CREDIT' : 'DEBIT',
          amount,
          date: pDate,
          description: `Pagamento imediato: ${description}`,
          balanceAfter: newBalance,
        },
      });

      return record;
    };

    return txExternal ? execute(txExternal) : prisma.$transaction(execute, { timeout: 30000 });
  },

  async update(companyId, id, data) {
    const record = await this.getById(companyId, id);
    let payload = sanitizeRecordData(data);
    if (record.status === 'PAID' || record.status === 'PARTIALLY_PAID') {
      // Se a única chave sendo atualizada for o chequeHistory, liberar.
      const keys = Object.keys(payload).filter(k => payload[k] !== undefined);
      const isOnlyHistory = keys.length === 1 && keys[0] === 'chequeHistory';
      if (!isOnlyHistory) {
        throw new AppError('Não é possível editar informações principais de um título já baixado. Estorne os pagamentos primeiro.', 400);
      }
    }

    if (payload.chequeHistory) {
      const timestamp = new Date().toLocaleString('pt-BR', { 
        day: '2-digit', month: '2-digit', year: 'numeric', 
        hour: '2-digit', minute: '2-digit' 
      });
      const newEntry = `[${timestamp}] - ${payload.chequeHistory}`;
      payload.chequeHistory = record.chequeHistory
        ? `${newEntry}\n${record.chequeHistory}` 
        : newEntry;
    }

    const categoryChanged = payload.categoryId !== undefined && payload.categoryId !== record.categoryId;
    const hasExplicitCostCenter = Object.prototype.hasOwnProperty.call(payload, 'costCenterId')
      && payload.costCenterId !== undefined;
    if (categoryChanged && !hasExplicitCostCenter) {
      payload = await applyDefaultCostCenter(prisma, companyId, payload);
    }
    const costCenterChanged = payload.costCenterId !== undefined && payload.costCenterId !== record.costCenterId;
    await assertFinancialReferences(prisma, companyId, payload, {
      requireActiveCostCenter: costCenterChanged,
    });

    return prisma.financialRecord.update({
      where: { id },
      data: payload,
    });
  },

  /**
   * Baixa (total ou parcial) de um título.
   *
   * Regra 1 do crédito em conta: se o valor recebido for MAIOR que o saldo em aberto
   * de um título a receber com cliente identificado, o título é quitado pelo que falta
   * e o excedente vira crédito em conta do cliente — tudo na mesma transação.
   *
   * Uso de crédito: em títulos a receber, `creditAmount` abate (parte d)o saldo em
   * aberto com o crédito em conta do cliente do título. Essa parte não passa pelo
   * banco. `amountPaid` passa a ser só o valor recebido em dinheiro e, se não for
   * informado, cobre o que o crédito não cobriu.
   */
  async pay(companyId, id, paymentData) {
    const {
      bankAccountId: bankAccountIdInput,
      paymentDate,
      amountPaid,
      creditAmount: creditAmountInput,
      paymentMethodId: paymentMethodIdInput,
      note,
      chequeNumber,
      chequeOwner,
      chequeDueDate,
      chequeCustomerId,
      chequeHistory
    } = paymentData;

    return prisma.$transaction(async (tx) => {
      const record = await tx.financialRecord.findFirst({
        where: { id, companyId },
        include: { sale: { select: { id: true, cod: true, clientId: true } } },
      });

      if (!record) throw new AppError('Título não encontrado', 404);
      if (record.status === 'PAID') throw new AppError('Título já está pago', 400);
      if (record.status === 'CANCELLED') throw new AppError('Título está cancelado', 400);

      const isRevenue = record.type === 'RECEIVABLE';
      const creditClientId = record.clientId || record.sale?.clientId || null;

      const totalAmount = Number(record.amount);
      const alreadyPaid = Number(record.paidAmount ?? 0);
      const remaining = round2(totalAmount - alreadyPaid);

      // Crédito em conta do cliente usado nesta baixa (só contas a receber)
      const creditToUse = round2(creditAmountInput ?? 0);
      if (!Number.isFinite(creditToUse) || creditToUse < 0) {
        throw new AppError('Valor de crédito a utilizar inválido', 400);
      }
      if (creditToUse > EPSILON) {
        if (!isRevenue) {
          throw new AppError('Crédito em conta só pode ser usado na baixa de contas a receber', 400);
        }
        if (!creditClientId) {
          throw new AppError('Vincule um cliente ao título para usar crédito em conta na baixa', 400);
        }
        if (creditToUse > remaining + EPSILON) {
          throw new AppError(
            `O crédito a utilizar (${formatBRL(creditToUse)}) não pode ser maior que o saldo em aberto do título (${formatBRL(remaining)})`,
            400,
          );
        }
      }

      // Valor recebido em dinheiro (entra no banco). Sem valor informado, cobre o que o crédito não cobriu.
      const cashAmount = round2(amountPaid ?? (remaining - creditToUse));
      if (!Number.isFinite(cashAmount) || cashAmount < 0) {
        throw new AppError('Valor da baixa inválido', 400);
      }
      const amountToUse = round2(cashAmount + creditToUse);
      if (amountToUse <= EPSILON) {
        throw new AppError('Valor da baixa inválido', 400);
      }
      const hasCash = cashAmount > EPSILON;

      // Baixa só com crédito não movimenta banco: aceita a conta/forma do próprio título
      const bankAccountId = bankAccountIdInput || (!hasCash ? record.bankAccountId : null);
      const paymentMethodId = paymentMethodIdInput || (!hasCash ? record.paymentMethodId : null);

      if (!bankAccountId) throw new AppError('Conta bancária é obrigatória', 400);
      if (!paymentMethodId) throw new AppError('Forma de pagamento é obrigatória', 400);

      const [validBankAccount, validPaymentMethod] = await Promise.all([
        tx.bankAccount.findFirst({ where: { id: bankAccountId, companyId } }),
        tx.paymentMethod.findFirst({ where: { id: paymentMethodId, companyId } }),
      ]);
      if (!validBankAccount) throw new AppError('Conta bancária não pertence à empresa atual', 400);
      if (!validPaymentMethod) throw new AppError('Forma de pagamento não pertence à empresa atual', 400);

      // Recebimento acima do saldo em aberto: a diferença vira crédito do cliente.
      // Como o crédito usado nunca passa do saldo em aberto, o excedente sai sempre do dinheiro.
      let appliedAmount = amountToUse;
      let creditAmount = 0;

      if (amountToUse > remaining + EPSILON) {
        if (!isRevenue) {
          throw new AppError('Valor da baixa não pode ser maior que o saldo em aberto', 400);
        }
        if (!creditClientId) {
          throw new AppError(
            'Valor recebido maior que o saldo em aberto. Vincule um cliente ao título para que o excedente vire crédito em conta.',
            400,
          );
        }
        appliedAmount = remaining;
        creditAmount = round2(amountToUse - remaining);
      }

      const pDate = parseDateInput(paymentDate);
      if (isNaN(pDate.getTime())) throw new AppError('Data de baixa inválida', 400);

      // 1. Criar a baixa (pagamento). `amount` é o que entrou no título (dinheiro +
      //    crédito usado); `creditUsed` é a parte paga com crédito do cliente e
      //    `creditGenerated` o excedente. Entrou no banco: amount - creditUsed + creditGenerated.
      const creditNote = creditToUse > EPSILON
        ? `Crédito em conta utilizado: ${formatBRL(creditToUse)}`
        : null;
      const payment = await tx.financialRecordPayment.create({
        data: {
          companyId,
          financialRecordId: id,
          amount: appliedAmount,
          creditGenerated: creditAmount,
          creditUsed: creditToUse,
          paymentDate: pDate,
          bankAccountId,
          paymentMethodId,
          note: [note, creditNote].filter(Boolean).join(' • ') || null,
        },
      });

      // 2/3. Banco e extrato só recebem o que foi pago em dinheiro
      if (hasCash) {
        const bankAccount = validBankAccount;
        if (!bankAccount) throw new AppError('Conta bancária não encontrada', 404);

        const balanceChange = isRevenue ? cashAmount : -cashAmount;
        const newBalance = Number(bankAccount.currentBalance) + Number(balanceChange);

        await tx.bankAccount.update({
          where: { id: bankAccountId },
          data: { currentBalance: newBalance },
        });

        const cashApplied = round2(appliedAmount - creditToUse);
        await tx.bankTransaction.create({
          data: {
            companyId,
            bankAccountId,
            financialRecordId: id,
            financialRecordPaymentId: payment.id,
            type: isRevenue ? 'CREDIT' : 'DEBIT',
            amount: cashAmount,
            date: pDate,
            description: creditAmount > 0
              ? `Baixa (${cashApplied.toFixed(2)}) + crédito em conta (${creditAmount.toFixed(2)}): ${record.description}`
              : `Baixa (${cashApplied.toFixed(2)}): ${record.description}`,
            balanceAfter: newBalance,
          },
        });
      }

      // 3.0 Parte paga com crédito em conta do cliente: consome o saldo dele.
      //     Falha (e desfaz tudo) se o saldo não cobrir — nunca fica negativo.
      if (creditToUse > EPSILON) {
        await clientCreditService.utilizarCredito({
          companyId,
          clientId: creditClientId,
          amount: creditToUse,
          saleId: record.sale?.clientId === creditClientId ? record.saleId : null,
          financialRecordId: record.id,
          financialRecordPaymentId: payment.id,
          userId: paymentData.userId || null,
          note: `Crédito utilizado na baixa do título #${record.cod} (${record.description})`,
        }, tx);
      }

      // 3.1 Excedente vira crédito do cliente (Regra 1)
      if (creditAmount > 0) {
        await clientCreditService.gerarCredito({
          companyId,
          clientId: creditClientId,
          amount: creditAmount,
          // Só vincula o pedido se ele for do mesmo cliente que recebe o crédito
          saleId: record.sale?.clientId === creditClientId ? record.saleId : null,
          financialRecordId: record.id,
          financialRecordPaymentId: payment.id,
          userId: paymentData.userId || null,
          note: `Pagamento a maior na baixa do título #${record.cod} (${record.description})`,
        }, tx);
      }

      // 4. Atualizar o título (paidAmount/status/paymentDate e campos de cheque)
      //    (`bankAccountId`/`paymentMethodId` já caem no do título quando a baixa é só crédito)
      const newPaidAmount = round2(alreadyPaid + appliedAmount);
      const isFullyPaid = newPaidAmount >= totalAmount - EPSILON;

      const updatedRecord = await tx.financialRecord.update({
        where: { id },
        data: {
          status: isFullyPaid ? 'PAID' : 'PARTIALLY_PAID',
          paidAmount: newPaidAmount,
          paymentDate: pDate, // última baixa
          bankAccountId: bankAccountId || record.bankAccountId,
          paymentMethodId: paymentMethodId || record.paymentMethodId,
          chequeNumber: chequeNumber || record.chequeNumber,
          chequeOwner: chequeOwner || record.chequeOwner,
          chequeDueDate: chequeDueDate
            ? parseDateInput(chequeDueDate)
            : record.chequeDueDate,
          chequeCustomerId: chequeCustomerId || record.chequeCustomerId,
          chequeHistory: chequeHistory !== undefined ? chequeHistory : record.chequeHistory,
        },
      });

      // `creditGenerated` deixa o controller/UI avisarem que sobrou saldo para o cliente
      return { ...updatedRecord, creditGenerated: creditAmount, creditUsed: creditToUse };
    }, { timeout: 30000 });
  },

  /**
   * Estorna baixas de um título: apaga o lançamento do extrato, devolve o saldo
   * da conta bancária, remove a baixa e recalcula status/paidAmount do título.
   *
   * Sem `paymentId`, estorna todas as baixas. O título volta a PENDING (ou
   * PARTIALLY_PAID, se sobrar alguma baixa) e volta a ser editável/excluível.
   *
   * Se a baixa tinha gerado crédito em conta (recebimento a maior), o crédito é
   * retirado do cliente no mesmo movimento. Se esse crédito já tiver sido gasto,
   * o estorno é bloqueado — não existe saldo negativo (Regra 11).
   */
  async reverse(companyId, id, paymentId = null, userId = null) {
    return prisma.$transaction(async (tx) => {
      const record = await tx.financialRecord.findFirst({
        where: { id, companyId },
        include: {
          payments: true,
          sale: { select: { id: true, cod: true, clientId: true } },
        },
      });

      if (!record) throw new AppError('Título não encontrado', 404);
      if (record.status === 'CANCELLED') throw new AppError('Título está cancelado', 400);
      if (record.payments.length === 0) throw new AppError('Este título não possui baixas para estornar', 400);

      const aEstornar = paymentId
        ? record.payments.filter((p) => p.id === paymentId)
        : record.payments;

      if (aEstornar.length === 0) throw new AppError('Baixa não encontrada neste título', 400);

      const isRevenue = record.type === 'RECEIVABLE';
      const creditClientId = record.clientId || record.sale?.clientId || null;

      // Antes de mexer em qualquer coisa: o crédito gerado por estas baixas ainda
      // está disponível? Se já foi usado em outro pedido, o estorno não pode seguir.
      const creditToUndo = round2(
        aEstornar.reduce((soma, p) => soma + Number(p.creditGenerated ?? 0), 0),
      );
      if (creditToUndo > EPSILON) {
        const client = await tx.client.findFirst({
          where: { id: creditClientId, companyId },
          select: { creditBalance: true },
        });
        const available = round2(client?.creditBalance ?? 0);
        if (available + EPSILON < creditToUndo) {
          throw new AppError(
            `Esta baixa gerou ${formatBRL(creditToUndo)} de crédito em conta e o cliente já utilizou parte dele (saldo atual: ${formatBRL(available)}). ` +
            'Estorne primeiro o uso do crédito nos pedidos envolvidos.',
            400,
          );
        }
      }

      for (const payment of aEstornar) {
        // 1. Apagar o extrato gerado por esta baixa (o BankTransaction referencia
        //    a baixa, então precisa sair antes dela).
        await tx.bankTransaction.deleteMany({
          where: { financialRecordPaymentId: payment.id },
        });

        // 2. Desfazer o crédito que esta baixa tinha gerado/usado, antes de apagá-la
        //    (as movimentações referenciam a baixa).
        const creditGerado = round2(payment.creditGenerated ?? 0);
        const creditUsado = round2(payment.creditUsed ?? 0);
        if (creditGerado > EPSILON || creditUsado > EPSILON) {
          await tx.clientCredit.updateMany({
            where: { financialRecordPaymentId: payment.id },
            data: { financialRecordPaymentId: null },
          });
        }
        if (creditUsado > EPSILON) {
          // Crédito usado para pagar o título volta para o cliente
          await clientCreditService.estornarMovimentacao({
            companyId,
            clientId: creditClientId,
            amount: creditUsado,
            financialRecordId: record.id,
            userId,
            note: `Estorno da baixa do título #${record.cod}: crédito utilizado devolvido ao cliente`,
          }, tx);
        }
        if (creditGerado > EPSILON) {
          await clientCreditService.estornarMovimentacao({
            companyId,
            clientId: creditClientId,
            amount: -creditGerado,
            financialRecordId: record.id,
            userId,
            note: `Estorno da baixa do título #${record.cod}: crédito em conta desfeito`,
          }, tx);
        }

        // 3. Devolver o saldo bancário: entrou o valor da baixa (menos a parte paga
        //    com crédito) + o excedente que virou crédito, então o estorno tira isso.
        const valor = round2(Number(payment.amount) - creditUsado + creditGerado);
        const bankAccount = valor > EPSILON
          ? await tx.bankAccount.findFirst({ where: { id: payment.bankAccountId, companyId } })
          : null;
        if (bankAccount) {
          await tx.bankAccount.update({
            where: { id: bankAccount.id },
            data: {
              currentBalance: Number(bankAccount.currentBalance) + (isRevenue ? -valor : valor),
            },
          });
        }

        // 4. Remover a baixa
        await tx.financialRecordPayment.delete({ where: { id: payment.id } });
      }

      // 4. Recalcular o título a partir do que sobrou
      const restantes = record.payments.filter((p) => !aEstornar.some((e) => e.id === p.id));
      const paidAmount = restantes.reduce((soma, p) => soma + Number(p.amount), 0);
      const total = Number(record.amount);

      let status = 'PENDING';
      if (paidAmount >= total - 0.000001) status = 'PAID';
      else if (paidAmount > 0) status = 'PARTIALLY_PAID';

      const ultima = restantes
        .slice()
        .sort((a, b) => new Date(b.paymentDate) - new Date(a.paymentDate))[0];

      return tx.financialRecord.update({
        where: { id },
        data: {
          status,
          paidAmount,
          paymentDate: ultima ? ultima.paymentDate : null,
        },
      });
    }, { timeout: 30000 });
  },

  async cancel(companyId, id) {
    const record = await this.getById(companyId, id);
    if (record.status === 'PAID') {
      throw new AppError('Não é possível cancelar um título já pago. Estorne o pagamento primeiro.', 400);
    }
    return prisma.financialRecord.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });
  },


  async delete(companyId, id) {
    try {
      console.log(`[financialRecordService.delete] Tentando excluir ID: ${id}, Company: ${companyId}`);
      
      const record = await prisma.financialRecord.findFirst({
        where: { id, companyId },
        include: { 
          sale: { 
            include: { status: true } 
          } 
        }
      });

      if (!record) {
        console.warn(`[financialRecordService.delete] Registro não encontrado: ${id}`);
        throw new AppError('Título não encontrado', 404);
      }

      console.log(`[financialRecordService.delete] Registro encontrado:`, {
        status: record.status,
        hasSale: !!record.saleId,
        saleStatus: record.sale?.status?.name
      });

      if (record.status === 'PAID' || record.status === 'PARTIALLY_PAID') {
        // PARTIALLY_PAID caía no delete e estourava erro de chave estrangeira
        // (500) por causa das baixas já lançadas. Bloqueia com a mesma mensagem.
        throw new AppError('Estorne o pagamento antes de excluir', 400);
      }

      // Removemos a validação de status da venda para permitir o fluxo: 
      // 1. Deletar a conta gerada
      // 2. Deletar o pedido
      
      if (record.purchaseId) {
        throw new AppError('Não é possível excluir título vinculado a uma compra sistêmica estrutural de forma avulsa.', 400);
      }

      const result = await prisma.financialRecord.delete({
        where: { id },
      });
      
      console.log(`[financialRecordService.delete] Excluído com sucesso: ${id}`);
      return result;
    } catch (error) {
      console.error(`[financialRecordService.delete] Erro ao excluir ${id}:`, error);
      throw error;
    }
  }
};
