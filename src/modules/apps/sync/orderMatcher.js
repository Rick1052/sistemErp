import { toCents } from './platformFee.js';

/**
 * Casamento de um pedido externo com uma venda que já existe no ERP.
 *
 * O mesmo pedido costuma chegar por dois caminhos — a loja (Shopify) e o
 * checkout que processou o pagamento (Appmax ou Yampi). Quem chegar primeiro
 * cria a venda; o segundo precisa reconhecer que é o mesmo pedido e apenas
 * acrescentar a sua taxa, senão a venda entra duplicada.
 *
 * Na dúvida o casamento falha em vez de arriscar: juntar pedidos de clientes
 * diferentes corrompe o histórico, enquanto uma venda duplicada é visível e
 * o usuário consegue resolver.
 */

const DEFAULT_WINDOW_HOURS = 72;
/** Frete e juros de parcelamento fazem os totais divergirem alguns centavos entre plataformas */
const DEFAULT_AMOUNT_TOLERANCE_CENTS = 5;

export function normalizeEmail(email) {
  if (!email) return null;
  const trimmed = String(email).trim().toLowerCase();
  return trimmed || null;
}

/** Janela de tempo em torno do pagamento, usada para limitar os candidatos */
export function matchWindow(paidAt, windowHours = DEFAULT_WINDOW_HOURS) {
  const anchor = paidAt ? new Date(paidAt) : new Date();
  const ms = windowHours * 60 * 60 * 1000;
  return { from: new Date(anchor.getTime() - ms), to: new Date(anchor.getTime() + ms) };
}

function timeDistance(paidAt, candidatePaidAt) {
  if (!paidAt || !candidatePaidAt) return Number.MAX_SAFE_INTEGER;
  return Math.abs(new Date(paidAt).getTime() - new Date(candidatePaidAt).getTime());
}

/**
 * Decide o que fazer com um pedido externo recém-lido.
 *
 * Retorna:
 *  - { action: 'skip', link }        já importado desta mesma plataforma
 *  - { action: 'attach', saleId }    é o mesmo pedido de outra plataforma: só somar a taxa
 *  - { action: 'create' }            pedido novo, precisa virar venda
 *  - { action: 'ambiguous', candidates } dois candidatos igualmente prováveis
 */
export async function resolveExternalOrder(client, companyId, external, options = {}) {
  const {
    windowHours = DEFAULT_WINDOW_HOURS,
    amountToleranceCents = DEFAULT_AMOUNT_TOLERANCE_CENTS,
  } = options;

  const existing = await client.salePlatformOrder.findUnique({
    where: {
      companyId_appKey_externalId: {
        companyId,
        appKey: external.appKey,
        externalId: String(external.externalId),
      },
    },
  });

  if (existing) return { action: 'skip', link: existing };

  const email = normalizeEmail(external.customerEmail);
  // Sem e-mail não há discriminador confiável: melhor criar e deixar o usuário ver
  if (!email) return { action: 'create' };

  const { from, to } = matchWindow(external.paidAt, windowHours);

  const candidates = await client.salePlatformOrder.findMany({
    where: {
      companyId,
      customerEmail: email,
      appKey: { not: external.appKey },
      paidAt: { gte: from, lte: to },
    },
  });

  if (candidates.length === 0) return { action: 'create' };

  const targetCents = toCents(external.baseAmount);
  const withinTolerance = candidates.filter(
    (c) => Math.abs(toCents(c.baseAmount) - targetCents) <= amountToleranceCents
  );

  if (withinTolerance.length === 0) return { action: 'create' };

  // Uma venda já vinculada a esta plataforma por outro pedido não pode receber
  // a taxa de novo — seriam dois pedidos distintos do mesmo cliente.
  const linkedSaleIds = new Set(
    (
      await client.salePlatformOrder.findMany({
        where: {
          companyId,
          appKey: external.appKey,
          saleId: { in: [...new Set(withinTolerance.map((c) => c.saleId))] },
        },
        select: { saleId: true },
      })
    ).map((row) => row.saleId)
  );

  const available = withinTolerance.filter((c) => !linkedSaleIds.has(c.saleId));
  if (available.length === 0) return { action: 'create' };

  const sorted = [...available].sort(
    (a, b) => timeDistance(external.paidAt, a.paidAt) - timeDistance(external.paidAt, b.paidAt)
  );

  const distinctSales = new Set(sorted.map((c) => c.saleId));
  if (distinctSales.size > 1) {
    const closest = timeDistance(external.paidAt, sorted[0].paidAt);
    const runnerUp = timeDistance(external.paidAt, sorted[1].paidAt);
    // Empate real: dois pedidos do mesmo cliente, mesmo valor, mesmo instante
    if (closest === runnerUp) {
      return { action: 'ambiguous', candidates: sorted };
    }
  }

  return { action: 'attach', saleId: sorted[0].saleId, matched: sorted[0] };
}
