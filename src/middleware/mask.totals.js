import { accessCanViewTotals } from '../modules/permissions/access.js';

/**
 * Remove valores consolidados (somatórios, saldos, KPIs) da resposta quando o
 * usuário está configurado para ver apenas o valor individual de cada
 * lançamento/pedido.
 *
 * IMPORTANTE: registre este middleware ANTES do cacheResponse na cadeia da rota.
 * Assim ele envolve o res.json por fora e mascara tanto no MISS quanto no HIT,
 * sem nunca gravar a versão mascarada no cache (que é compartilhado por empresa,
 * não por usuário).
 *
 * `paths` usa notação por ponto e aceita `*` para percorrer arrays:
 *   'summary'                  -> remove a chave summary do topo
 *   '*.currentBalance'         -> resposta é um array: remove o campo de cada item
 *   'transactions.*.balanceAfter'
 */
export function maskTotals(paths) {
  return (req, res, next) => {
    if (accessCanViewTotals(req.access)) return next();

    const originalJson = res.json.bind(res);
    res.json = (body) => originalJson(stripPaths(body, paths));

    next();
  };
}

function stripPaths(body, paths) {
  return paths.reduce((acc, path) => removePath(acc, path.split('.')), body);
}

/**
 * Remove um caminho sem mutar a estrutura original — o objeto recebido pode ser
 * a própria entrada do cache em memória.
 */
function removePath(node, segments) {
  if (node === null || typeof node !== 'object') return node;

  const [head, ...rest] = segments;

  if (head === '*') {
    if (!Array.isArray(node)) return node;
    let changed = false;
    const mapped = node.map((item) => {
      const next = removePath(item, rest);
      if (next !== item) changed = true;
      return next;
    });
    return changed ? mapped : node;
  }

  if (Array.isArray(node)) return node;
  if (!Object.hasOwn(node, head)) return node;

  if (rest.length === 0) {
    const clone = { ...node };
    delete clone[head];
    return clone;
  }

  const child = removePath(node[head], rest);
  if (child === node[head]) return node;
  return { ...node, [head]: child };
}

/**
 * Bloqueia rotas que só existem para entregar valores consolidados (DRE, por
 * exemplo) quando o usuário só pode ver valores individuais.
 */
export function requireTotalsAccess() {
  return (req, res, next) => {
    if (accessCanViewTotals(req.access)) return next();

    return res.status(403).json({
      message:
        'Seu acesso permite ver apenas valores individuais. Este demonstrativo é consolidado.',
      requiresTotals: true,
    });
  };
}
