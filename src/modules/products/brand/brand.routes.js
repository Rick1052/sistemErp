import express from 'express';

import { authMiddleware } from "../../../middleware/auth.middleware.js";
import { requireCompany } from "../../../middleware/require.company.js";
import { validate } from "../../../middleware/validate.middleware.js";

import { createBrandSchema, updateBrandSchema } from "./brand.schema.js";
import { createController, deleteController, getAllController, getByIdController, updateController } from './brand.controller.js';
import { requireAnyPermission, requirePermission } from '../../../middleware/require.permission.js';

const router = express.Router();

router.use(authMiddleware, requireCompany);

router.post(
    '/', requirePermission('brands.manage'),
    validate(createBrandSchema),
    createController
)

router.get(
    '/', requireAnyPermission('brands.view', 'products.view'),
    getAllController
)

router.get(
    '/:id', requireAnyPermission('brands.view', 'products.view'),
    getByIdController
)

router.put(
    '/:id', requirePermission('brands.manage'),
    validate(updateBrandSchema),
    updateController
)

router.delete(
    '/:id', requirePermission('brands.delete'),
    deleteController
)

export default router;