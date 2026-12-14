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

// Autenticação e empresa PRIMEIRO: é o requireCompany que popula `req.access`.
// Se a checagem de permissão rodar antes, `req.access` está vazio e ela sempre passa.
router.use(authMiddleware, requireCompany);

// Leitura é usada por várias telas (vendas, orçamentos, financeiro, relatórios)
const CAN_READ_CLIENTS = [
    'clients.view',
    'sales.view',
    'budgets.view',
    'receivables.view',
    'payables.view',
    'reports.sales.view',
    'reports.commercial.view',
    'reports.cheques.view',
];

router.post(
    "/", requirePermission('clients.manage'),
    validate(createClientSchema),
    createController
);

router.get(
    "/", requireAnyPermission(...CAN_READ_CLIENTS),
    listController
);

router.get(
    "/:id", requireAnyPermission(...CAN_READ_CLIENTS),
    getByIdController
);

router.put(
    "/:id", requirePermission('clients.manage'),
    validate(updateClientSchema),
    updateController
)

router.delete(
    "/:id", requirePermission('clients.delete'),
    deleteControler
)

router.delete(
    "/", requirePermission('clients.delete'),
    deleteManyController
)

export default router
