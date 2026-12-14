import express from 'express';

import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { requireCompany } from "../../../middleware/require.company.js";
import { validate } from "../../../middleware/validate.middleware.js";
import { createController, getByProductIdController, updateController } from './pdTax.controller.js';
import { createProductTaxSchema, updateProductTaxSchema } from './pdTax.schema.js';
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

// Autenticação e empresa PRIMEIRO: é o requireCompany que popula `req.access`.
// Se a checagem de permissão rodar antes, `req.access` está vazio e ela sempre passa.
router.use(authMiddleware, requireCompany);

router.post(
    '/', requirePermission('products.manage'),
    validate(createProductTaxSchema),
    createController
)

router.get(
    '/:productId', requireAnyPermission('products.view', 'sales.view'),
    getByProductIdController
)

router.put(
    '/:productId', requirePermission('products.manage'),
    validate(updateProductTaxSchema),
    updateController
)

export default router;