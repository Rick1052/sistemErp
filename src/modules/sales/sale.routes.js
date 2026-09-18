import { Router } from 'express';
import { saleController } from './sale.controller.js';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { validate } from '../../middleware/validate.middleware.js';
import { createSaleSchema, updateSaleStatusSchema, generateReceivablesSchema } from './sale.schema.js';
import { requireAnyPermission, requirePermission } from '../../middleware/require.permission.js';

const routes = Router();

routes.use(authMiddleware, requireCompany);

routes.get('/', requirePermission('sales.view'), saleController.list);
// Antes de '/:id' para o Express não tratar 'last-prices' como um id de pedido
routes.get('/last-prices', requireAnyPermission('sales.view', 'budgets.view'), saleController.lastPricesForClient);
routes.get('/:id', requirePermission('sales.view'), saleController.getById);
routes.post('/', requirePermission('sales.manage'), validate(createSaleSchema), saleController.create);
routes.post('/:id/generate-receivables', requireAnyPermission('sales.manage', 'receivables.manage'), validate(generateReceivablesSchema), saleController.generateReceivables);
routes.put('/:id', requirePermission('sales.manage'), validate(createSaleSchema), saleController.update);
routes.delete('/:id', requirePermission('sales.delete'), saleController.delete);
routes.patch('/:id/status', requirePermission('sales.manage'), validate(updateSaleStatusSchema), saleController.updateStatus);

export default routes;
