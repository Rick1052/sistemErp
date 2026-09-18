import { appsService } from './apps.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const appsController = {
  list: asyncHandler(async (req, res) => {
    const result = await appsService.list(req.companyId);
    return res.json(result);
  }),

  get: asyncHandler(async (req, res) => {
    const app = await appsService.get(req.companyId, req.params.appKey);
    return res.json(app);
  }),

  install: asyncHandler(async (req, res) => {
    const app = await appsService.install(req.companyId, req.params.appKey, req.validatedBody);
    return res.status(201).json(app);
  }),

  update: asyncHandler(async (req, res) => {
    const app = await appsService.update(req.companyId, req.params.appKey, req.validatedBody);
    return res.json(app);
  }),

  setEnabled: asyncHandler(async (req, res) => {
    const app = await appsService.setEnabled(req.companyId, req.params.appKey, req.validatedBody.enabled);
    return res.json(app);
  }),

  uninstall: asyncHandler(async (req, res) => {
    const app = await appsService.uninstall(req.companyId, req.params.appKey);
    return res.json(app);
  }),
};
