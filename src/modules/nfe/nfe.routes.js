import { Router } from 'express';
import { nfeController } from './nfe.controller.js';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { requireRole } from '../../middleware/require.role.js';
import { validate } from '../../middleware/validate.middleware.js';
import { configureCompanySchema, setAmbienteSchema, cancelNfeSchema, updateDraftSchema } from './nfe.schema.js';
import { requireAnyPermission, requirePermission } from '../../middleware/require.permission.js';

const routes = Router();

// Rota pública — chamada pela Focus NFe, sem autenticação de usuário (validada por assinatura própria)
routes.post('/webhook', nfeController.webhook);

routes.use(authMiddleware, requireCompany);

routes.get('/empresa', requireAnyPermission('settings.nfe.view', 'nfe.view'), nfeController.getConfig);
routes.put('/empresa', requirePermission('settings.nfe.manage'), requireRole('ADMIN'), validate(configureCompanySchema), nfeController.configureCompany);
routes.put('/empresa/ambiente', requirePermission('settings.nfe.manage'), requireRole('ADMIN'), validate(setAmbienteSchema), nfeController.setAmbiente);

routes.get('/', requirePermission('nfe.view'), nfeController.list);
routes.get('/emissoes/:id', requirePermission('nfe.view'), nfeController.getEmission);
routes.put('/emissoes/:id', requirePermission('nfe.emit'), validate(updateDraftSchema), nfeController.updateDraft);

routes.post('/vendas/:saleId/rascunho', requirePermission('nfe.emit'), nfeController.createDraft);
routes.post('/vendas/:saleId', requirePermission('nfe.emit'), nfeController.emit);
routes.get('/vendas/:saleId', requirePermission('nfe.view'), nfeController.getStatus);
routes.post('/vendas/:saleId/cancelar', requirePermission('nfe.cancel'), validate(cancelNfeSchema), nfeController.cancel);

export default routes;
