import crypto from 'crypto';
import prisma from '../../../database/prisma.js';
import { AppError } from '../../../utils/AppError.js';
import logger from '../../../utils/logger.js';
import { decryptSecret } from '../../../utils/crypto.js';
import { findApp, defaultSettings } from '../apps.catalog.js';
import { shopifyClient, yampiClient, appmaxClient } from './platformClients.js';
import { importExternalOrder, attachPendingOrder, detachOrder } from './orderImporter.js';

/** Quantas páginas uma sincronização percorre antes de parar e continuar na próxima */
const MAX_PAGES_PER_SYNC = 10;
/** Primeira sincronização olha esta janela para trás */
const FIRST_SYNC_LOOKBACK_DAYS = 30;

export function generateWebhookToken() {
  return crypto.randomBytes(24).toString('hex');
}

function credentialsOf(installation) {
  if (!installation.credentialsEnc) return {};
  return JSON.parse(decryptSecret(installation.credentialsEnc)) || {};
}

function settingsOf(app, installation) {
  return { ...defaultSettings(app), ...(installation.settings || {}) };
}

function syncStartDate(installation) {
  if (installation.lastSyncAt) return installation.lastSyncAt;
  const date = new Date();
  date.setDate(date.getDate() - FIRST_SYNC_LOOKBACK_DAYS);
  return date;
}

function emptyResult() {
  return { read: 0, attached: 0, pending: 0, skipped: 0, unpaid: 0, invalid: 0 };
}

function tally(result, outcome) {
  switch (outcome.action) {
    case 'attached':
      result.attached += 1;
      break;
    case 'pending':
      result.pending += 1;
      break;
    case 'skip':
      result.skipped += 1;
      break;
    case 'skipped-unpaid':
      result.unpaid += 1;
      break;
    default:
      result.invalid += 1;
  }
}

/** Lê as páginas de pedidos da Shopify e importa cada uma */
async function syncShopify(companyId, credentials, settings) {
  const result = emptyResult();
  let pageInfo = null;

  for (let page = 0; page < MAX_PAGES_PER_SYNC; page += 1) {
    const { orders, nextPageInfo } = await shopifyClient.listOrders(credentials, {
      updatedAtMin: settings.__since,
      financialStatus: settings.orderFinancialStatus || 'paid',
      pageInfo,
    });

    for (const order of orders) {
      result.read += 1;
      tally(result, await importExternalOrder(prisma, companyId, 'shopify', order, settings));
    }

    if (!nextPageInfo) break;
    pageInfo = nextPageInfo;
  }

  return result;
}

async function syncYampi(companyId, credentials, settings) {
  const result = emptyResult();
  let page = 1;

  for (let i = 0; i < MAX_PAGES_PER_SYNC; i += 1) {
    const { orders, hasNextPage, nextPage } = await yampiClient.listOrders(credentials, {
      updatedAtMin: settings.__since,
      page,
    });

    for (const order of orders) {
      result.read += 1;
      tally(result, await importExternalOrder(prisma, companyId, 'yampi', order, settings));
    }

    if (!hasNextPage) break;
    page = nextPage;
  }

  return result;
}

export const syncService = {
  /**
   * Sincroniza os pedidos de um app instalado.
   *
   * A Appmax não entra aqui: a API dela só consulta pedido por id, então os
   * pedidos chegam exclusivamente pelo webhook.
   */
  async syncApp(companyId, appKey) {
    const app = findApp(appKey);
    if (!app) throw new AppError('Aplicativo não encontrado', 404);

    const installation = await prisma.appInstallation.findUnique({
      where: { companyId_appKey: { companyId, appKey } },
    });
    if (!installation) throw new AppError(`${app.name} não está instalado`, 404);
    if (!installation.enabled) throw new AppError(`${app.name} está pausado`, 409);

    if (appKey === 'appmax') {
      throw new AppError(
        'A Appmax não permite listar pedidos pela API. Os pedidos chegam pelo webhook — configure a URL no painel da Appmax.',
        409
      );
    }

    const credentials = credentialsOf(installation);
    const settings = { ...settingsOf(app, installation), __since: syncStartDate(installation) };
    const startedAt = new Date();

    try {
      let result;
      if (appKey === 'shopify') result = await syncShopify(companyId, credentials, settings);
      else if (appKey === 'yampi') result = await syncYampi(companyId, credentials, settings);
      else throw new AppError(`Sincronização não implementada para ${app.name}`, 501);

      await prisma.appInstallation.update({
        where: { companyId_appKey: { companyId, appKey } },
        data: { lastSyncAt: startedAt, status: 'CONNECTED', lastErrorMessage: null },
      });

      logger.info({ msg: 'Sincronização concluída', appKey, companyId, ...result });
      return result;
    } catch (error) {
      await prisma.appInstallation.update({
        where: { companyId_appKey: { companyId, appKey } },
        data: { status: 'ERROR', lastErrorMessage: error.message?.slice(0, 500) || 'Falha desconhecida' },
      });
      throw error;
    }
  },

  /**
   * Processa uma notificação da Appmax. O token da URL identifica a empresa,
   * já que a plataforma não conhece o nosso companyId.
   */
  async handleAppmaxWebhook(token, payload) {
    const installation = await prisma.appInstallation.findUnique({
      where: { webhookToken: token },
    });

    if (!installation || installation.appKey !== 'appmax') {
      // Não revela se o token existe
      throw new AppError('Webhook não reconhecido', 404);
    }
    if (!installation.enabled) return { ignored: 'app pausado' };

    const app = findApp('appmax');
    const settings = settingsOf(app, installation);
    const credentials = credentialsOf(installation);

    // O corpo do webhook já traz o pedido, mas relemos pela API para não
    // confiar em valores vindos de fora antes de gravar custo.
    const orderId = payload?.data?.order?.id ?? payload?.order?.id ?? payload?.data?.id;
    if (!orderId) return { ignored: 'payload sem id de pedido' };

    let order;
    try {
      order = await appmaxClient.getOrder(credentials, {
        environment: settings.environment || 'sandbox',
        orderId,
      });
    } catch (error) {
      logger.warn({
        msg: 'Falha ao reler pedido da Appmax no webhook',
        companyId: installation.companyId,
        orderId,
        error: error.message,
      });
      throw error;
    }

    const outcome = await importExternalOrder(
      prisma,
      installation.companyId,
      'appmax',
      order,
      settings
    );

    await prisma.appInstallation.update({
      where: { companyId_appKey: { companyId: installation.companyId, appKey: 'appmax' } },
      data: { lastSyncAt: new Date(), status: 'CONNECTED', lastErrorMessage: null },
    });

    return { action: outcome.action };
  },

  /** Pedidos externos importados que ainda não correspondem a uma venda */
  async listPendingOrders(companyId, { appKey, page = 1, limit = 25 } = {}) {
    const where = { companyId, saleId: null, ...(appKey ? { appKey } : {}) };

    const [orders, total] = await Promise.all([
      prisma.salePlatformOrder.findMany({
        where,
        orderBy: { paidAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.salePlatformOrder.count({ where }),
    ]);

    return {
      orders,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  },

  /** Pedidos externos e custos vinculados a uma venda */
  async listBySale(companyId, saleId) {
    return prisma.salePlatformOrder.findMany({
      where: { companyId, saleId },
      orderBy: { appKey: 'asc' },
    });
  },

  async attachToSale(companyId, linkId, saleId) {
    const sale = await prisma.sale.findFirst({ where: { id: saleId, companyId } });
    if (!sale) throw new AppError('Pedido não encontrado', 404);

    const result = await prisma.$transaction((tx) => attachPendingOrder(tx, companyId, linkId, saleId));

    if (!result.ok) {
      const messages = {
        'not-found': 'Pedido externo não encontrado',
        'already-linked': 'Este pedido externo já está vinculado a uma venda',
        'platform-already-on-sale': 'Esta venda já tem um pedido desta plataforma vinculado',
      };
      throw new AppError(messages[result.reason] || 'Não foi possível vincular', 409);
    }

    return result;
  },

  async detachFromSale(companyId, linkId) {
    const result = await prisma.$transaction((tx) => detachOrder(tx, companyId, linkId));

    if (!result.ok) {
      const messages = {
        'not-found': 'Pedido externo não encontrado',
        'not-linked': 'Este pedido externo não está vinculado a nenhuma venda',
      };
      throw new AppError(messages[result.reason] || 'Não foi possível desvincular', 409);
    }

    return result;
  },
};
