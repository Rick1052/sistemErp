import express from 'express';

import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { requireCompany } from "../../../middleware/require.company.js";
import { validate } from "../../../middleware/validate.middleware.js";
import { createController, listController } from './stockMovement.controller.js';
import { createMovementSchema } from './stockMovement.schema.js';
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

router.post(
    '/', requirePermission('stock.manage'),
    authMiddleware,
    requireCompany,
    validate(createMovementSchema),
    createController
)

router.get(
    '/', requireAnyPermission('stock.view', 'products.view'),
    authMiddleware,
    requireCompany,
    listController
)

export default router;