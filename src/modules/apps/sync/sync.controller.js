import { syncService } from './sync.service.js';
import { asyncHandler } from '../../../utils/asyncHandler.js';
import logger from '../../../utils/logger.js';

export const syncController = {
  sync: asyncHandler(async (req, res) => {
    const result = await syncService.syncApp(req.companyId, req.params.appKey);
    return res.json(result);
  }),

  listPending: asyncHandler(async (req, res) => {
    const { page, limit, appKey } = req.query;
    const result = await syncService.listPendingOrders(req.companyId, {
      appKey: appKey || undefined,
      page: parseInt(page) > 0 ? parseInt(page) : 1,
      limit: parseInt(limit) > 0 ? parseInt(limit) : 25,
    });
    return res.json(result);
  }),

  listBySale: asyncHandler(async (req, res) => {
    const orders = await syncService.listBySale(req.companyId, req.params.saleId);
    return res.json(orders);
  }),

  attach: asyncHandler(async (req, res) => {
    const result = await syncService.attachToSale(
      req.companyId,
      req.params.linkId,
      req.validatedBody.saleId
    );
    return res.json(result);
  }),

  detach: asyncHandler(async (req, res) => {
    const result = await syncService.detachFromSale(req.companyId, req.params.linkId);
    return res.json(result);
  }),

  /**
   * Callback público da Appmax. Responde 200 mesmo em falha de processamento
   * para a plataforma não entrar em loop de reenvio — o erro fica no log e no
   * status do app.
   */
  appmaxWebhook: asyncHandler(async (req, res) => {
    try {
      const result = await syncService.handleAppmaxWebhook(req.params.token, req.body);
      return res.json({ received: true, ...result });
    } catch (error) {
      logger.warn({
        msg: 'Webhook da Appmax falhou',
        status: error.statusCode,
        error: error.message,
      });
      if (error.statusCode === 404) return res.status(404).json({ received: false });
      return res.json({ received: true, processed: false });
    }
  }),
};
