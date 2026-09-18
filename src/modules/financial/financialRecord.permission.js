import prisma from '../../database/prisma.js';
import { accessHas } from '../permissions/access.js';

const RESOURCE_BY_TYPE = {
  RECEIVABLE: 'receivables',
  PAYABLE: 'payables',
};

/**
 * Títulos financeiros compartilham as mesmas rotas para contas a receber e a
 * pagar — a permissão necessária depende do `type` do registro. Este middleware
 * resolve o tipo e cobra a chave correspondente (`receivables.pay`,
 * `payables.delete`, ...).
 *
 * Quando o tipo não pode ser determinado (listagem sem filtro), exige as duas
 * pontas, já que a resposta traria os dois tipos.
 */
export function requireRecordPermission(action) {
  return async (req, res, next) => {
    // ADMIN ou usuário sem perfil configurado: nada a checar e nenhuma query extra.
    if (!req.access || req.access.unrestricted) return next();

    try {
      const type = await resolveRecordType(req);

      if (type && RESOURCE_BY_TYPE[type]) {
        const required = `${RESOURCE_BY_TYPE[type]}.${action}`;
        if (accessHas(req.access, required)) return next();
        return deny(res, required);
      }

      const required = [`receivables.${action}`, `payables.${action}`];
      if (required.every((key) => accessHas(req.access, key))) return next();
      return deny(res, required);
    } catch (error) {
      return next(error);
    }
  };
}

async function resolveRecordType(req) {
  // Com um id na rota, o tipo vem sempre do banco — nunca do corpo da requisição,
  // que o cliente controla.
  if (req.params?.id) {
    const record = await prisma.financialRecord.findFirst({
      where: { id: req.params.id, companyId: req.companyId },
      select: { type: true },
    });
    return record?.type || null;
  }

  const fromQuery = normalizeType(req.query?.type);
  if (fromQuery) return fromQuery;

  return normalizeType(req.body?.type);
}

function normalizeType(value) {
  if (typeof value !== 'string') return null;
  const upper = value.toUpperCase();
  return RESOURCE_BY_TYPE[upper] ? upper : null;
}

function deny(res, requiredPermission) {
  return res.status(403).json({
    message: 'Você não tem permissão para esta ação',
    requiredPermission,
  });
}
