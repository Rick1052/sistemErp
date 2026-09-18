import express from 'express';

import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { requireCompany } from "../../../middleware/require.company.js";
import { validate } from "../../../middleware/validate.middleware.js";

import { createWarehouseSchema } from "./warehouse.schema.js";
import { createController, deleteController, getAllController, getByIdController, updateController } from './warehouse.controller.js';
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

router.use(authMiddleware, requireCompany);

router.post(
    '/', requirePermission('warehouses.manage'),
    validate(createWarehouseSchema),
    createController
)

router.get(
    '/', requireAnyPermission('warehouses.view', 'products.view', 'stock.view', 'sales.manage'),
    getAllController
)

router.get(
    '/:id', requireAnyPermission('warehouses.view', 'products.view', 'stock.view'),
    getByIdController
)

router.put(
    '/:id', requirePermission('warehouses.manage'),
    validate(createWarehouseSchema),
    updateController
)

router.delete(
    '/:id', requirePermission('warehouses.delete'),
    deleteController
)

export default router;