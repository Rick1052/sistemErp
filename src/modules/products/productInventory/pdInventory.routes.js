import express from 'express';

import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { requireCompany } from "../../../middleware/require.company.js";
import { validate } from "../../../middleware/validate.middleware.js";
import { createController, getByProductController, updateController } from './pdInventory.controller.js';
import { createInventorySchema, updateInventorySchema } from './pdInventory.schema.js';
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

// Autenticação e empresa PRIMEIRO: é o requireCompany que popula `req.access`.
// Se a checagem de permissão rodar antes, `req.access` está vazio e ela sempre passa.
router.use(authMiddleware, requireCompany);

router.post(
    '/', requireAnyPermission('stock.manage', 'products.manage'), // cadastro de produto cria o estoque inicial
    validate(createInventorySchema),
    createController
)

router.get(
    '/:productId', requireAnyPermission('stock.view', 'products.view', 'sales.view'),
    getByProductController
)

router.put(
    '/:productId', requireAnyPermission('stock.manage', 'products.manage'),
    validate(updateInventorySchema),
    updateController
)

export default router;