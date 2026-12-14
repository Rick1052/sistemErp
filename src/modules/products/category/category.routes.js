import express from 'express';

import { createController, getByIdController, listController, deleteController, updateController } from "./category.controller.js";

import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { requireCompany } from "../../../middleware/require.company.js";
import { validate } from "../../../middleware/validate.middleware.js";

import { createCategorySchema, updateCategorySchema } from "./category.schema.js";
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

router.use(authMiddleware, requireCompany);

router.post(
    '/', requirePermission('categories.manage'),
    validate(createCategorySchema),
    createController
)

router.get(
    '/', requireAnyPermission('categories.view', 'products.view', 'reports.commercial.view', 'reports.products.view'),
    listController
)

router.get(
    '/:id', requireAnyPermission('categories.view', 'products.view', 'reports.commercial.view', 'reports.products.view'),
    getByIdController
)

router.put(
    '/:id', requirePermission('categories.manage'),
    validate(updateCategorySchema),
    updateController
)

router.delete(
    '/:id', requirePermission('categories.delete'),
    deleteController
)

export default router;