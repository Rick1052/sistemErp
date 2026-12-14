import express from 'express';

import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { requireCompany } from "../../../middleware/require.company.js";
import { validate } from "../../../middleware/validate.middleware.js";

import { createTagSchema } from "./tag.schema.js";
import { createController, deleteController, getAllController, getByIdController, updateController } from './tag.controller.js';
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

// Autenticação e empresa PRIMEIRO: é o requireCompany que popula `req.access`.
// Se a checagem de permissão rodar antes, `req.access` está vazio e ela sempre passa.
router.use(authMiddleware, requireCompany);

router.post(
    '/', requirePermission('tags.manage'),
    validate(createTagSchema),
    createController
)

router.get(
    '/', requireAnyPermission('tags.view', 'products.view'),
    getAllController
)

router.get(
    '/:id', requireAnyPermission('tags.view', 'products.view'),
    getByIdController
)

router.put(
    '/:id', requirePermission('tags.manage'),
    validate(createTagSchema),
    updateController
)

router.delete(
    '/:id', requirePermission('tags.delete'),
    deleteController
)

export default router;