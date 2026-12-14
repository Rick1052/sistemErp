import { asyncHandler } from '../../utils/asyncHandler.js';
import { cacheBumpVersion } from '../../utils/cache.js';
import { freightVehicleService } from './freightVehicle.service.js';

async function invalidateFreightVehicleCaches(companyId) {
  await cacheBumpVersion({ companyId, resource: 'freightVehicles' });
  await cacheBumpVersion({ companyId, resource: 'sales' });
  await cacheBumpVersion({ companyId, resource: 'reports' });
}

export const freightVehicleController = {
  list: asyncHandler(async (req, res) => {
    res.json(await freightVehicleService.list(req.companyId, req.query));
  }),

  getById: asyncHandler(async (req, res) => {
    res.json(await freightVehicleService.getById(req.companyId, req.params.id));
  }),

  create: asyncHandler(async (req, res) => {
    const vehicle = await freightVehicleService.create(req.companyId, req.validatedBody);
    await invalidateFreightVehicleCaches(req.companyId);
    res.status(201).json(vehicle);
  }),

  update: asyncHandler(async (req, res) => {
    const vehicle = await freightVehicleService.update(req.companyId, req.params.id, req.validatedBody);
    await invalidateFreightVehicleCaches(req.companyId);
    res.json(vehicle);
  }),

  updateStatus: asyncHandler(async (req, res) => {
    const vehicle = await freightVehicleService.updateStatus(req.companyId, req.params.id, req.validatedBody.status);
    await invalidateFreightVehicleCaches(req.companyId);
    res.json(vehicle);
  }),
};
