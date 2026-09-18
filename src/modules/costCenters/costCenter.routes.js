import { Router } from 'express';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { validate } from '../../middleware/validate.middleware.js';
import { costCenterController } from './costCenter.controller.js';
import {
  createCostCenterSchema,
  updateCostCenterSchema,
  updateCostCenterStatusSchema,
} from './costCenter.schema.js';
import { requireAnyPermission, requirePermission } from '../../middleware/require.permission.js';

const router = Router();
router.use(authMiddleware, requireCompany);

router.get('/', requireAnyPermission('costCenters.view', 'sales.view', 'budgets.view', 'receivables.view', 'payables.view', 'dre.view'), costCenterController.list);
router.get('/:id', requireAnyPermission('costCenters.view', 'sales.view', 'budgets.view', 'receivables.view', 'payables.view', 'dre.view'), costCenterController.getById);
router.post('/', requirePermission('costCenters.manage'), validate(createCostCenterSchema), costCenterController.create);
router.put('/:id', requirePermission('costCenters.manage'), validate(updateCostCenterSchema), costCenterController.update);
router.patch('/:id', requirePermission('costCenters.manage'), validate(updateCostCenterSchema), costCenterController.update);
router.patch('/:id/status', requirePermission('costCenters.manage'), validate(updateCostCenterStatusSchema), costCenterController.updateStatus);

// Exclusão física não é exposta: centros vinculados permanecem preservados e só podem ser inativados.
export default router;

