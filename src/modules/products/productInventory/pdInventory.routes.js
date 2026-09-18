import express from 'express';

import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { requireCompany } from "../../../middleware/require.company.js";
import { validate } from "../../../middleware/validate.middleware.js";
import { createController, getByProductController, updateController } from './pdInventory.controller.js';
import { createInventorySchema, updateInventorySchema } from './pdInventory.schema.js';
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

router.post(
    '/', requirePermission('stock.manage'),
    authMiddleware,
    requireCompany,
    validate(createInventorySchema),
    createController
)

router.get(
    '/:productId', requireAnyPermission('stock.view', 'products.view', 'sales.view'),
    authMiddleware,
    requireCompany,
    getByProductController
)

router.put(
    '/:productId', requirePermission('stock.manage'),
    authMiddleware,
    requireCompany,
    validate(updateInventorySchema),
    updateController
)

export default router;