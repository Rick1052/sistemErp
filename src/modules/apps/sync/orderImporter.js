import { computePlatformFee, feeRuleFromSettings, sumPlatformFees } from './platformFee.js';
import { normalizeOrder, resolveFeeBase } from './normalizers.js';
import { resolveExternalOrder, normalizeEmail } from './orderMatcher.js';

/**
 * Grava um pedido externo já lido da plataforma, decidindo se ele:
 *  - já foi importado (nada a fazer);
 *  - é o mesmo pedido que outra plataforma já trouxe (soma a taxa na venda);
 *  - ainda não tem venda no ERP (fica pendente, com o custo já calculado).
 *
 * Recebe o client do Prisma por parâmetro para rodar dentro de transação e
 * para poder ser testado sem banco.
 */
export async function importExternalOrder(client, companyId, appKey, rawOrder, settings = {}, options = {}) {
  const normalized = normalizeOrder(appKey, rawOrder);

  if (!normalized.externalId || normalized.externalId === 'undefined') {
    return { action: 'invalid', reason: 'pedido externo sem id' };
  }

  // Pedido não pago não gera custo: as plataformas cobram sobre o que foi pago
  if (!normalized.isPaid) {
    return { action: 'skipped-unpaid', normalized };
  }

  const decision = await resolveExternalOrder(client, companyId, {
    appKey,
    externalId: normalized.externalId,
    customerEmail: normalized.customerEmail,
    baseAmount: resolveFeeBase(normalized, settings),
    paidAt: normalized.paidAt,
  }, options);

  if (decision.action === 'skip') {
    return { action: 'skip', link: decision.link, normalized };
  }

  const base = resolveFeeBase(normalized, settings);
  const fee = computePlatformFee(base, feeRuleFromSettings(settings));
  const saleId = decision.action === 'attach' ? decision.saleId : null;

  const link = await client.salePlatformOrder.create({
    data: {
      companyId,
      saleId,
      appKey,
      externalId: normalized.externalId,
      externalNumber: normalized.externalNumber,
      externalStatus: normalized.externalStatus,
      customerEmail: normalizeEmail(normalized.customerEmail),
      paidAt: normalized.paidAt,
      baseAmount: fee.baseAmount,
      feePercent: fee.feePercent,
      feeFixed: fee.feeFixed,
      feeAmount: fee.feeAmount,
      payload: normalized.raw,
    },
  });

  if (saleId) {
    await recalculateSaleFees(client, companyId, saleId);
  }

  return {
    action: decision.action === 'attach' ? 'attached' : 'pending',
    link,
    normalized,
    ambiguous: decision.action === 'ambiguous',
  };
}

/**
 * Recalcula o total de taxas de uma venda a partir dos vínculos gravados.
 * Somar sempre do zero evita que um reprocessamento duplique o valor.
 */
export async function recalculateSaleFees(client, companyId, saleId) {
  const links = await client.salePlatformOrder.findMany({
    where: { companyId, saleId },
    select: { feeAmount: true },
  });

  const platformFeeTotal = sumPlatformFees(links);

  await client.sale.update({
    where: { id: saleId },
    data: { platformFeeTotal },
  });

  return platformFeeTotal;
}

/** Vincula manualmente um pedido externo pendente a uma venda do ERP */
export async function attachPendingOrder(client, companyId, linkId, saleId) {
  const link = await client.salePlatformOrder.findFirst({
    where: { id: linkId, companyId },
  });

  if (!link) return { ok: false, reason: 'not-found' };
  if (link.saleId) return { ok: false, reason: 'already-linked' };

  const conflicting = await client.salePlatformOrder.findFirst({
    where: { companyId, saleId, appKey: link.appKey },
  });
  if (conflicting) return { ok: false, reason: 'platform-already-on-sale' };

  const updated = await client.salePlatformOrder.update({
    where: { id: linkId },
    data: { saleId },
  });

  const platformFeeTotal = await recalculateSaleFees(client, companyId, saleId);
  return { ok: true, link: updated, platformFeeTotal };
}

/** Desvincula um pedido externo, devolvendo-o à fila de pendentes */
export async function detachOrder(client, companyId, linkId) {
  const link = await client.salePlatformOrder.findFirst({ where: { id: linkId, companyId } });
  if (!link) return { ok: false, reason: 'not-found' };
  if (!link.saleId) return { ok: false, reason: 'not-linked' };

  const previousSaleId = link.saleId;
  await client.salePlatformOrder.update({ where: { id: linkId }, data: { saleId: null } });
  const platformFeeTotal = await recalculateSaleFees(client, companyId, previousSaleId);

  return { ok: true, platformFeeTotal };
}
