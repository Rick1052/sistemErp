import prisma from '../../database/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { reserveSequenceRange } from '../../utils/createWithSequence.js';
import { parseDateInput } from '../../utils/date.js';

/** Tipos aceitos e a sequência que cada um consome */
const SEQUENCE_BY_TYPE = {
  RECEIVABLE: 'standaloneReceipt',
  PAYABLE: 'standalonePaymentReceipt',
};

function normalizeType(value) {
  const type = String(value || 'RECEIVABLE').toUpperCase();
  if (!SEQUENCE_BY_TYPE[type]) {
    throw new AppError('Tipo de recibo inválido', 400);
  }
  return type;
}

/**
 * Recibo avulso — movimento de dinheiro que não passou por um título do financeiro.
 *
 * RECEIVABLE: a empresa recebeu de um cliente e assina o recibo.
 * PAYABLE:    a empresa pagou um fornecedor, que assina o recibo.
 *
 * Existe só para dar numeração sequencial (uma série por tipo) e permitir a 2ª
 * via. De propósito NÃO cria FinancialRecord nem movimenta conta bancária: quem
 * precisa de efeito no caixa lança um título e imprime o recibo da baixa.
 */
export const standaloneReceiptService = {
  async list(companyId, { page = 1, limit = 25, search, type } = {}) {
    const parsedPage = Number(page) > 0 ? Number(page) : 1;
    const parsedLimit = Number(limit) > 0 ? Number(limit) : 25;
    const where = { companyId };

    // Sem tipo informado devolve os dois talões — o filtro é de quem chama
    if (type) where.type = normalizeType(type);

    if (search) {
      const term = String(search).trim();
      const cod = Number(term.replace(/\D/g, ''));
      where.OR = [
        { payerName: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
      ];
      if (Number.isFinite(cod) && cod > 0) where.OR.push({ cod });
    }

    const [total, receipts] = await Promise.all([
      prisma.standaloneReceipt.count({ where }),
      prisma.standaloneReceipt.findMany({
        where,
        include: { user: { select: { id: true, name: true } } },
        orderBy: { cod: 'desc' },
        skip: (parsedPage - 1) * parsedLimit,
        take: parsedLimit,
      }),
    ]);

    return {
      receipts,
      meta: {
        total,
        page: parsedPage,
        limit: parsedLimit,
        totalPages: Math.ceil(total / parsedLimit) || 1,
      },
    };
  },

  async getById(companyId, id) {
    const receipt = await prisma.standaloneReceipt.findFirst({
      where: { id, companyId },
      include: { user: { select: { id: true, name: true } } },
    });
    if (!receipt) throw new AppError('Recibo não encontrado', 404);
    return receipt;
  },

  async create(companyId, userId, data) {
    const type = normalizeType(data.type);

    const amount = Number(data.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError('Informe um valor maior que zero', 400);
    }

    const payerName = String(data.payerName || '').trim();
    if (!payerName) {
      throw new AppError(
        type === 'PAYABLE'
          ? 'Informe quem recebeu o valor'
          : 'Informe de quem o valor foi recebido',
        400,
      );
    }

    const description = String(data.description || '').trim();
    if (!description) throw new AppError('Informe a que o recebimento se refere', 400);

    // Só amarra ao cadastro se ele for mesmo da empresa — o nome digitado continua
    // valendo como contraparte do recibo. Cliente vale no recebimento, fornecedor
    // no pagamento; o do outro tipo é descartado.
    let clientId = type === 'RECEIVABLE' ? data.clientId || null : null;
    if (clientId) {
      const client = await prisma.client.findFirst({
        where: { id: clientId, companyId },
        select: { id: true },
      });
      if (!client) clientId = null;
    }

    let supplierId = type === 'PAYABLE' ? data.supplierId || null : null;
    if (supplierId) {
      const supplier = await prisma.supplier.findFirst({
        where: { id: supplierId, companyId },
        select: { id: true },
      });
      if (!supplier) supplierId = null;
    }

    // Cada tipo consome a sua própria sequência, então os dois talões têm nº 1.
    // reserveSequenceRange só reserva o número; o create é nosso porque
    // createWithSequence deriva o model do nome da sequência.
    return prisma.$transaction(async (tx) => {
      const cod = await reserveSequenceRange(SEQUENCE_BY_TYPE[type], companyId, 1, tx);

      return tx.standaloneReceipt.create({
        data: {
          cod,
          companyId,
          type,
          clientId,
          supplierId,
          payerName,
          payerDocument: data.payerDocument ? String(data.payerDocument).trim() : null,
          amount,
          description,
          date: parseDateInput(data.date),
          userId: userId || null,
        },
      });
    });
  },
};
