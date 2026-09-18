import express from 'express';

import { createController, getAllController, deleteController, getByIdController, updateController } from './supplier.controller.js';

import { authMiddleware } from '../../../middleware/auth.middleware.js';
import { requireCompany } from '../../../middleware/require.company.js';
import { validate } from '../../../middleware/validate.middleware.js';

import { createSupplierSchema } from './supplier.schema.js'
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

router.post(
    '/', requirePermission('suppliers.manage'),
    authMiddleware,
    requireCompany,
    validate(createSupplierSchema),
    createController
)

router.get(
    '/', requireAnyPermission('suppliers.view', 'products.view', 'payables.view'),
    authMiddleware,
    requireCompany,
    getAllController
)

router.get(
    '/:id', requireAnyPermission('suppliers.view', 'products.view', 'payables.view'),
    authMiddleware,
    requireCompany,
    getByIdController
)

router.put(
    '/:id', requirePermission('suppliers.manage'),
    authMiddleware,
    requireCompany,
    validate(createSupplierSchema),
    updateController
)

router.delete(
    '/:id', requirePermission('suppliers.delete'),
    authMiddleware,
    requireCompany,
    deleteController
)

export default router; 