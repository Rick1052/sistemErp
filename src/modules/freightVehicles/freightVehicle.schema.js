import { z } from 'zod';

export const FREIGHT_VEHICLE_TYPES = [
  'CARRETA', 'CAMINHAO', 'TRUCK', 'TOCO', 'BITREM', 'VAN', 'UTILITARIO', 'OUTRO',
];

const nullableDescription = z
  .union([z.string().trim().max(200, 'A descrição deve ter no máximo 200 caracteres'), z.null()])
  .optional();

export const createFreightVehicleSchema = z.object({
  type: z.enum(FREIGHT_VEHICLE_TYPES, { message: 'Tipo de veículo inválido' }),
  plate: z.string().trim().min(1, 'Placa é obrigatória').max(10, 'Placa inválida'),
  description: nullableDescription,
  status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
}).strict();

export const updateFreightVehicleSchema = createFreightVehicleSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Informe ao menos um campo para atualizar');

export const updateFreightVehicleStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'INACTIVE']),
}).strict();
