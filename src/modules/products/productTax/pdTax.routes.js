import express from 'express';

import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { requireCompany } from "../../../middleware/require.company.js";
import { validate } from "../../../middleware/validate.middleware.js";
import { createController, getByProductIdController, updateController } from './pdTax.controller.js';
import { createProductTaxSchema, updateProductTaxSchema } from './pdTax.schema.js';
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

router.post(
    '/', requirePermission('products.manage'),
    authMiddleware,
    requireCompany,
    validate(createProductTaxSchema),
    createController
)

router.get(
    '/:productId', requireAnyPermission('products.view', 'sales.view'),
    authMiddleware,
    requireCompany,
    getByProductIdController
)

router.put(
    '/:productId', requirePermission('products.manage'),
    authMiddleware,
    requireCompany,
    validate(updateProductTaxSchema),
    updateController
)

export default router;