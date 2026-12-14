import express from 'express';

import { authMiddleware } from '../../../middleware/auth.middleware.js';
import { requireCompany } from '../../../middleware/require.company.js';
import { validate } from '../../../middleware/validate.middleware.js';

import { createProductSchema, updateProductSchema } from './product.schema.js';
import { createController, deleteController, getAllController, getByIdController, updateController } from './product.controller.js';
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

router.use(authMiddleware, requireCompany);

router.post(
    '/', requirePermission('products.manage'),
    validate(createProductSchema),
    createController
)

router.get(
    '/', requireAnyPermission('products.view', 'sales.view', 'budgets.view', 'stock.view', 'reports.commercial.view', 'reports.products.view'),
    getAllController
)

router.get(
    '/:id', requireAnyPermission('products.view', 'sales.view', 'budgets.view', 'stock.view', 'reports.commercial.view', 'reports.products.view'),
    getByIdController
)

router.put(
    '/:id', requirePermission('products.manage'),
    validate(updateProductSchema),
    updateController
)

router.delete(
    '/:id', requirePermission('products.delete'),
    deleteController
)

export default router;