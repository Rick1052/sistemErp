import express from 'express';

import { createController, getAllController, deleteController, getByIdController, updateController } from './supplier.controller.js';

import { authMiddleware } from '../../../middleware/auth.middleware.js';
import { requireCompany } from '../../../middleware/require.company.js';
import { validate } from '../../../middleware/validate.middleware.js';

import { createSupplierSchema } from './supplier.schema.js'
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

// Autenticação e empresa PRIMEIRO: é o requireCompany que popula `req.access`.
// Se a checagem de permissão rodar antes, `req.access` está vazio e ela sempre passa.
router.use(authMiddleware, requireCompany);

router.post(
    '/', requirePermission('suppliers.manage'),
    validate(createSupplierSchema),
    createController
)

router.get(
    '/', requireAnyPermission('suppliers.view', 'products.view', 'payables.view', 'receivables.view'),
    getAllController
)

router.get(
    '/:id', requireAnyPermission('suppliers.view', 'products.view', 'payables.view', 'receivables.view'),
    getByIdController
)

router.put(
    '/:id', requirePermission('suppliers.manage'),
    validate(createSupplierSchema),
    updateController
)

router.delete(
    '/:id', requirePermission('suppliers.delete'),
    deleteController
)

export default router; 