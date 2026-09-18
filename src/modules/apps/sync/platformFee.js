/**
 * Cálculo do custo que cada plataforma cobra por pedido.
 *
 * Nenhuma das três plataformas devolve a taxa real no pedido: a Yampi fatura um
 * percentual sobre pedidos pagos semanalmente, a Shopify cobra a taxa de gateway
 * externo na fatura dela e a Appmax trabalha com percentual negociado. Então o
 * custo por pedido é sempre derivado da regra configurada no app.
 */

/** Converte Decimal do Prisma, string ou número em centavos inteiros */
export function toCents(value) {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number)) return 0;
  return Math.round(number * 100);
}

export function fromCents(cents) {
  return Math.round(cents) / 100;
}

/**
 * Custo de uma plataforma sobre um pedido: percentual sobre a base + valor fixo.
 *
 * A conta é feita em centavos porque somar frações de percentual em float
 * acumula erro que aparece no fechamento do mês.
 */
export function computePlatformFee(baseAmount, { feePercent = 0, feeFixed = 0 } = {}) {
  const baseCents = toCents(baseAmount);
  const percent = Number(feePercent ?? 0);
  const fixedCents = toCents(feeFixed);

  if (!Number.isFinite(percent) || percent < 0) {
    throw new Error('feePercent inválido');
  }

  const percentCents = Math.round((baseCents * percent) / 100);
  const totalCents = Math.max(0, percentCents + fixedCents);

  return {
    baseAmount: fromCents(baseCents),
    feePercent: percent,
    feeFixed: fromCents(fixedCents),
    feeAmount: fromCents(totalCents),
  };
}

/**
 * Regra de custo lida das configurações do app instalado.
 * A Shopify chama o percentual de `gatewayFeePercent` porque o que ela cobra é a
 * taxa de gateway externo, não uma comissão sobre a venda.
 */
export function feeRuleFromSettings(settings = {}) {
  const percent = settings.feePercent ?? settings.gatewayFeePercent ?? 0;
  return {
    feePercent: Number(percent) || 0,
    feeFixed: Number(settings.feeFixed ?? 0) || 0,
  };
}

/** Soma das taxas de todas as plataformas ligadas a um pedido */
export function sumPlatformFees(platformOrders = []) {
  const totalCents = platformOrders.reduce((acc, po) => acc + toCents(po.feeAmount), 0);
  return fromCents(totalCents);
}
