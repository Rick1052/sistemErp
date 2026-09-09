import { standaloneReceiptService } from './standaloneReceipt.service.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const standaloneReceiptController = {
  list: asyncHandler(async (req, res) => {
    const { companyId } = req;
    const { page, limit, search, type } = req.query;
    const result = await standaloneReceiptService.list(companyId, { page, limit, search, type });
    return res.json(result);
  }),

  getById: asyncHandler(async (req, res) => {
    const { companyId } = req;
    const receipt = await standaloneReceiptService.getById(companyId, req.params.id);
    return res.json(receipt);
  }),

  create: asyncHandler(async (req, res) => {
    const { companyId } = req;
    const { id: userId } = req.user;
    const receipt = await standaloneReceiptService.create(
      companyId,
      userId,
      req.validatedBody ?? req.body,
    );
    return res.status(201).json(receipt);
  }),
};
