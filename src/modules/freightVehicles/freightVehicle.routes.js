import { Router } from 'express';
import { authMiddleware } from '../../middleware/auth.middleware.js';
import { requireCompany } from '../../middleware/require.company.js';
import { validate } from '../../middleware/validate.middleware.js';
import { requireAnyPermission, requirePermission } from '../../middleware/require.permission.js';
import { freightVehicleController } from './freightVehicle.controller.js';
import {
  createFreightVehicleSchema,
  updateFreightVehicleSchema,
  updateFreightVehicleStatusSchema,
} from './freightVehicle.schema.js';

const router = Router();
router.use(authMiddleware, requireCompany);

// Leitura também para quem lança pedidos (seleção do veículo) e para quem vê a DRE
const CAN_READ = ['freightVehicles.view', 'sales.view', 'budgets.view', 'dre.view', 'reports.dre.view'];

router.get('/', requireAnyPermission(...CAN_READ), freightVehicleController.list);
router.get('/:id', requireAnyPermission(...CAN_READ), freightVehicleController.getById);
router.post('/', requirePermission('freightVehicles.manage'), validate(createFreightVehicleSchema), freightVehicleController.create);
router.put('/:id', requirePermission('freightVehicles.manage'), validate(updateFreightVehicleSchema), freightVehicleController.update);
router.patch('/:id/status', requirePermission('freightVehicles.manage'), validate(updateFreightVehicleStatusSchema), freightVehicleController.updateStatus);

// Sem exclusão física: veículos com pedidos vinculados só são inativados.
export default router;
