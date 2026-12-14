import { Router } from 'express';
import { userController } from './user.controller.js';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { requireAnyPermission, requirePermission } from '../../middleware/require.permission.js';

const router = Router();

// Todas as rotas de usuários de empresa exigem autenticação e empresa selecionada
router.use(authMiddleware, requireCompany);

router.get('/', requireAnyPermission('settings.team.view', 'reports.commercial.view'), userController.listMembers);
router.post('/', requirePermission('settings.team.manage'), userController.addMember);
router.put('/:id', requirePermission('settings.team.manage'), userController.updateMember);
router.delete('/:id', requirePermission('settings.team.manage'), userController.removeMember);

export default router;
