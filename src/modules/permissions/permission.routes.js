import { Router } from 'express';
import { permissionController } from './permission.controller.js';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { requirePermission } from '../../middleware/require.permission.js';
import { validate } from '../../middleware/validate.middleware.js';
import { setUserAccessSchema } from './permission.schema.js';

const router = Router();

router.use(authMiddleware, requireCompany);

// Qualquer usuário autenticado precisa conhecer o próprio acesso para montar a UI
router.get('/me', permissionController.getMine);

// Administração de acessos — protegida pela própria permissão de equipe
router.get('/catalog', requirePermission('settings.team.view'), permissionController.getCatalog);
router.get('/users', requirePermission('settings.team.view'), permissionController.listCompanyAccess);
router.get('/users/:userId', requirePermission('settings.team.view'), permissionController.getUserAccess);
router.put(
  '/users/:userId',
  requirePermission('settings.team.manage'),
  validate(setUserAccessSchema),
  permissionController.setUserAccess,
);
router.delete('/users/:userId', requirePermission('settings.team.manage'), permissionController.resetUserAccess);

export default router;
