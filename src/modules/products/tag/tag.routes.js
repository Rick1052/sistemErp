import express from 'express';

import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { requireCompany } from "../../../middleware/require.company.js";
import { validate } from "../../../middleware/validate.middleware.js";

import { createTagSchema } from "./tag.schema.js";
import { createController, deleteController, getAllController, getByIdController, updateController } from './tag.controller.js';
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

router.post(
    '/', requirePermission('tags.manage'),
    authMiddleware,
    requireCompany,
    validate(createTagSchema),
    createController
)

router.get(
    '/', requireAnyPermission('tags.view', 'products.view'),
    authMiddleware,
    requireCompany,
    getAllController
)

router.get(
    '/:id', requireAnyPermission('tags.view', 'products.view'),
    authMiddleware,
    requireCompany,
    getByIdController
)

router.put(
    '/:id', requirePermission('tags.manage'),
    authMiddleware,
    requireCompany,
    validate(createTagSchema),
    updateController
)

router.delete(
    '/:id', requirePermission('tags.delete'),
    authMiddleware,
    requireCompany,
    deleteController
)

export default router;