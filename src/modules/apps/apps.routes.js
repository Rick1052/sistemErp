import { Router } from 'express';
import { appsController } from './apps.controller.js';
import { syncController } from './sync/sync.controller.js';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { requireRole } from '../../middleware/require.role.js';
import { validate } from '../../middleware/validate.middleware.js';
import { installAppSchema, updateAppSchema, setEnabledSchema, attachOrderSchema } from './apps.schema.js';
import { requireAnyPermission, requirePermission } from '../../middleware/require.permission.js';

const routes = Router();

// Público — a Appmax só notifica por push e não conhece o companyId;
// o token da URL é o que identifica a empresa.
routes.post('/webhooks/appmax/:token', syncController.appmaxWebhook);

routes.use(authMiddleware, requireCompany);

// Pedidos externos: declarados antes das rotas por :appKey para não colidir
routes.get('/pedidos-externos/pendentes', requireAnyPermission('settings.apps.view', 'sales.view'), syncController.listPending);
routes.get('/pedidos-externos/venda/:saleId', requireAnyPermission('settings.apps.view', 'sales.view'), syncController.listBySale);
routes.post(
  '/pedidos-externos/:linkId/vincular', requirePermission('sales.manage'),
  requireRole('ADMIN'),
  validate(attachOrderSchema),
  syncController.attach
);
routes.delete('/pedidos-externos/:linkId/vinculo', requirePermission('sales.manage'), requireRole('ADMIN'), syncController.detach);

routes.get('/', requirePermission('settings.apps.view'), appsController.list);
routes.get('/:appKey', requirePermission('settings.apps.view'), appsController.get);

// Instalar/configurar envolve credenciais de sistemas externos: só ADMIN
routes.post('/:appKey/instalar', requirePermission('settings.apps.manage'), requireRole('ADMIN'), validate(installAppSchema), appsController.install);
routes.post('/:appKey/sincronizar', requirePermission('settings.apps.manage'), requireRole('ADMIN'), syncController.sync);
routes.put('/:appKey', requirePermission('settings.apps.manage'), requireRole('ADMIN'), validate(updateAppSchema), appsController.update);
routes.patch('/:appKey/ativo', requirePermission('settings.apps.manage'), requireRole('ADMIN'), validate(setEnabledSchema), appsController.setEnabled);
routes.delete('/:appKey', requirePermission('settings.apps.manage'), requireRole('ADMIN'), appsController.uninstall);

export default routes;
