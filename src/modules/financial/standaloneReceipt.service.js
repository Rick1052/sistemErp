import prisma from '../../database/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { createWithSequence } from '../../utils/createWithSequence.js';
import { parseDateInput } from '../../utils/date.js';

/**
 * Recibo avulso — recebimento que não passou por um título do financeiro.
 *
 * Existe só para dar numeração sequencial por empresa e permitir a 2ª via.
 * De propósito NÃO cria FinancialRecord nem movimenta conta bancária: quem
 * precisa de efeito no caixa lança um título e imprime o recibo da baixa.
 */
export const standaloneReceiptService = {
  async list(companyId, { page = 1, limit = 25, search } = {}) {
    const parsedPage = Number(page) > 0 ? Number(page) : 1;
    const parsedLimit = Number(limit) > 0 ? Number(limit) : 25;
    const where = { companyId };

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
    const amount = Number(data.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError('Informe um valor maior que zero', 400);
    }

    const payerName = String(data.payerName || '').trim();
    if (!payerName) throw new AppError('Informe de quem o valor foi recebido', 400);

    const description = String(data.description || '').trim();
    if (!description) throw new AppError('Informe a que o recebimento se refere', 400);

    // Só amarra ao cliente se ele for mesmo da empresa — o nome digitado continua
    // valendo como pagador do recibo.
    let clientId = data.clientId || null;
    if (clientId) {
      const client = await prisma.client.findFirst({
        where: { id: clientId, companyId },
        select: { id: true },
      });
      if (!client) clientId = null;
    }

    return createWithSequence('standaloneReceipt', companyId, {
      clientId,
      payerName,
      payerDocument: data.payerDocument ? String(data.payerDocument).trim() : null,
      amount,
      description,
      date: parseDateInput(data.date),
      userId: userId || null,
    });
  },
};
