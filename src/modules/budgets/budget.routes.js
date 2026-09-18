import { Router } from 'express';
import { budgetController } from './budget.controller.js';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { validate } from '../../middleware/validate.middleware.js';
import { cacheResponse } from '../../middleware/cache.middleware.js';
import {
  createBudgetSchema,
  updateBudgetSchema,
  updateBudgetStatusSchema,
} from './budget.schema.js';
import { requirePermission } from '../../middleware/require.permission.js';

const routes = Router();

routes.use(authMiddleware, requireCompany);

routes.get('/dashboard', requirePermission('budgets.view'), cacheResponse('budgets', 60), budgetController.getDashboard);
routes.get('/', requirePermission('budgets.view'), cacheResponse('budgets', 60), budgetController.list);
routes.get('/:id', requirePermission('budgets.view'), budgetController.getById);
routes.post('/', requirePermission('budgets.manage'), validate(createBudgetSchema), budgetController.create);
routes.put('/:id', requirePermission('budgets.manage'), validate(updateBudgetSchema), budgetController.update);
routes.patch('/:id/status', requirePermission('budgets.manage'), validate(updateBudgetStatusSchema), budgetController.updateStatus);
routes.post('/:id/convert-to-sale', requirePermission('sales.manage'), budgetController.convertToSale);
routes.delete('/:id', requirePermission('budgets.delete'), budgetController.delete);

export default routes;
