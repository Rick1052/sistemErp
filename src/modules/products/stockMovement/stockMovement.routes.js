import express from 'express';

import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { requireCompany } from "../../../middleware/require.company.js";
import { validate } from "../../../middleware/validate.middleware.js";
import { createController, listController } from './stockMovement.controller.js';
import { createMovementSchema } from './stockMovement.schema.js';
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

// Autenticação e empresa PRIMEIRO: é o requireCompany que popula `req.access`.
// Se a checagem de permissão rodar antes, `req.access` está vazio e ela sempre passa.
router.use(authMiddleware, requireCompany);

router.post(
    '/', requirePermission('stock.manage'),
    validate(createMovementSchema),
    createController
)

router.get(
    '/', requireAnyPermission('stock.view', 'products.view'),
    listController
)

export default router;