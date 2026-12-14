import prisma from '../../database/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { createWithSequence } from '../../utils/createWithSequence.js';

export const FREIGHT_VEHICLE_TYPE_LABELS = {
  CARRETA: 'Carreta',
  CAMINHAO: 'Caminhão',
  TRUCK: 'Truck',
  TOCO: 'Toco',
  BITREM: 'Bitrem',
  VAN: 'Van',
  UTILITARIO: 'Utilitário',
  OUTRO: 'Outro',
};

/** "abc-1d23" -> "ABC1D23" (aceita placa antiga e Mercosul) */
export function normalizePlate(raw) {
  return String(raw ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Rótulo usado na DRE e nos relatórios: "Carreta · ABC1D23" */
export function freightVehicleLabel(vehicle) {
  if (!vehicle) return 'Sem veículo';
  const type = FREIGHT_VEHICLE_TYPE_LABELS[vehicle.type] || vehicle.type;
  return `${type} · ${vehicle.plate}`;
}

function normalizePayload(data) {
  const payload = {};
  if (data.type !== undefined) payload.type = data.type;
  if (data.plate !== undefined) {
    const plate = normalizePlate(data.plate);
    if (plate.length < 7 || plate.length > 8) {
      throw new AppError('Placa inválida. Use o formato ABC1234 ou ABC1D23', 400);
    }
    payload.plate = plate;
  }
  if (data.description !== undefined) {
    const description = data.description == null ? '' : String(data.description).trim();
    payload.description = description || null;
  }
  if (data.status !== undefined) payload.status = data.status;
  return payload;
}

function mapUniqueError(error) {
  if (error?.code === 'P2002') {
    throw new AppError('Já existe um veículo com esta placa nesta empresa', 409);
  }
  throw error;
}

export async function assertFreightVehicleBelongsToCompany(
  client,
  companyId,
  freightVehicleId,
  { requireActive = false } = {},
) {
  if (!freightVehicleId) return null;
  const vehicle = await client.freightVehicle.findFirst({ where: { id: freightVehicleId, companyId } });
  if (!vehicle) throw new AppError('Veículo de frete não encontrado nesta empresa', 400);
  if (requireActive && vehicle.status !== 'ACTIVE') {
    throw new AppError('Veículo de frete inativo não pode ser usado em novos pedidos', 400);
  }
  return vehicle;
}

export function buildFreightVehicleService(client = prisma, sequenceCreator = createWithSequence) {
  return {
    async list(companyId, filters = {}) {
      const where = { companyId };
      const status = filters.status ? String(filters.status).toUpperCase() : null;
      if (status && !['ACTIVE', 'INACTIVE', 'ALL'].includes(status)) {
        throw new AppError('Status de veículo inválido', 400);
      }
      if (status && status !== 'ALL') where.status = status;

      const search = String(filters.search ?? '').trim();
      if (search) {
        where.OR = [
          { plate: { contains: normalizePlate(search) || search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ];
      }

      return client.freightVehicle.findMany({
        where,
        include: { _count: { select: { sales: true } } },
        orderBy: [{ status: 'asc' }, { type: 'asc' }, { plate: 'asc' }],
      });
    },

    async getById(companyId, id) {
      const vehicle = await client.freightVehicle.findFirst({
        where: { id, companyId },
        include: { _count: { select: { sales: true } } },
      });
      if (!vehicle) throw new AppError('Veículo de frete não encontrado', 404);
      return vehicle;
    },

    async create(companyId, data) {
      const payload = normalizePayload(data);
      if (!payload.type || !payload.plate) throw new AppError('Tipo e placa são obrigatórios', 400);
      try {
        return await sequenceCreator('freightVehicle', companyId, {
          ...payload,
          status: payload.status || 'ACTIVE',
        });
      } catch (error) {
        mapUniqueError(error);
      }
    },

    async update(companyId, id, data) {
      await this.getById(companyId, id);
      const payload = normalizePayload(data);
      if (Object.keys(payload).length === 0) throw new AppError('Nenhuma alteração informada', 400);
      try {
        return await client.freightVehicle.update({ where: { id }, data: payload });
      } catch (error) {
        mapUniqueError(error);
      }
    },

    async updateStatus(companyId, id, status) {
      await this.getById(companyId, id);
      return client.freightVehicle.update({ where: { id }, data: { status } });
    },
  };
}

export const freightVehicleService = buildFreightVehicleService();
