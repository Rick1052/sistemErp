import express from 'express';
import { 
    createController, 
    listController, 
    getByIdController, 
    deleteControler,
    updateController,
    deleteManyController
} from "./client.controller.js";

import { authMiddleware } from "./../../middleware/auth.middleware.js";
import { requireCompany } from '../../middleware/require.company.js';
import { validate } from '../../middleware/validate.middleware.js';

import { createClientSchema, updateClientSchema } from '../client/client.schema.js';
import { requireAnyPermission, requirePermission } from '../../middleware/require.permission.js';

const router = express.Router();

router.post(
    "/", requirePermission('clients.manage'), 
    authMiddleware, 
    requireCompany,
    validate(createClientSchema),
    createController
);

router.get(
    "/", requireAnyPermission('clients.view', 'sales.view', 'budgets.view', 'receivables.view'), 
    authMiddleware, 
    requireCompany,
    listController
);

router.get(
    "/:id", requireAnyPermission('clients.view', 'sales.view', 'budgets.view', 'receivables.view'), 
    authMiddleware, 
    requireCompany,
    getByIdController
);

router.put(
    "/:id", requirePermission('clients.manage'),
    authMiddleware,
    requireCompany,
    validate(updateClientSchema),
    updateController
)

router.delete(
    "/:id", requirePermission('clients.delete'),
    authMiddleware, 
    requireCompany,
    deleteControler
)

router.delete(
    "/", requirePermission('clients.delete'),
    authMiddleware,
    requireCompany,
    deleteManyController
)

export default router