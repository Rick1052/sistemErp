import { Router } from 'express';
import { saleStatusController } from './saleStatus.controller.js';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { requireAnyPermission, requirePermission } from '../../middleware/require.permission.js';

const router = Router();

router.use(authMiddleware, requireCompany);

router.get('/', requireAnyPermission('sales.view', 'budgets.view', 'settings.saleStatuses.view'), saleStatusController.list);
router.post('/seed', requirePermission('settings.saleStatuses.manage'), saleStatusController.seed); // Endpoint helper para criar os iniciais
router.get('/:id', requireAnyPermission('sales.view', 'budgets.view', 'settings.saleStatuses.view'), saleStatusController.getById);
router.post('/', requirePermission('settings.saleStatuses.manage'), saleStatusController.create);
router.put('/:id', requirePermission('settings.saleStatuses.manage'), saleStatusController.update);
router.delete('/:id', requirePermission('settings.saleStatuses.manage'), saleStatusController.delete);

export default router;
