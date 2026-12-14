/**
 * Catálogo de permissões do ERP.
 *
 * É a fonte única da verdade: o backend usa as chaves para proteger rotas e o
 * frontend consome este mesmo catálogo (GET /api/permissions/catalog) para
 * montar a tela de configuração. Não duplicar a lista no frontend.
 *
 * Chave de permissão = `${item.key}.${action}` (ex.: `clients.view`).
 */

/** Rótulos das ações usadas nos checkboxes */
export const ACTION_LABELS = {
  view: 'Acessar',
  manage: 'Criar / Editar',
  delete: 'Excluir',
  pay: 'Baixar / Liquidar',
  reverse: 'Estornar / Cancelar',
  emit: 'Emitir',
  cancel: 'Cancelar',
  transfer: 'Transferir entre contas',
  cost: 'Ver preço de custo',
};

/**
 * Ações que só fazem sentido junto com o acesso de leitura. Ao conceder qualquer
 * uma delas, `view` é concedida junto (evita configuração inconsistente).
 */
const ACTIONS_IMPLYING_VIEW = ['manage', 'delete', 'pay', 'reverse', 'emit', 'cancel', 'transfer', 'cost'];

export const PERMISSION_BLOCKS = [
  {
    key: 'dashboard',
    label: 'Painel',
    description: 'Tela inicial com os indicadores da empresa',
    items: [
      {
        key: 'dashboard',
        label: 'Dashboard',
        description: 'Indicadores de vendas, recebimentos e caixa',
        actions: ['view'],
      },
    ],
  },
  {
    key: 'cadastros',
    label: 'Cadastros',
    description: 'Clientes, fornecedores, produtos e estruturas de apoio',
    items: [
      { key: 'clients', label: 'Clientes', description: 'Cadastro de clientes', actions: ['view', 'manage', 'delete'] },
      { key: 'suppliers', label: 'Fornecedores', description: 'Cadastro de fornecedores', actions: ['view', 'manage', 'delete'] },
      {
        key: 'products',
        label: 'Produtos',
        description: 'Cadastro de produtos, preços e tributação',
        actions: ['view', 'manage', 'delete', 'cost'],
      },
      { key: 'categories', label: 'Categorias de Produto', description: 'Árvore de categorias', actions: ['view', 'manage', 'delete'] },
      { key: 'brands', label: 'Marcas', description: 'Cadastro de marcas', actions: ['view', 'manage', 'delete'] },
      { key: 'tags', label: 'Tags', description: 'Etiquetas de classificação', actions: ['view', 'manage', 'delete'] },
      { key: 'warehouses', label: 'Depósitos', description: 'Locais de estoque', actions: ['view', 'manage', 'delete'] },
      { key: 'stock', label: 'Estoque e Movimentações', description: 'Saldos, entradas, saídas e ajustes', actions: ['view', 'manage'] },
      { key: 'freightVehicles', label: 'Veículos de Frete', description: 'Carretas, caminhões e placas usados nas entregas', actions: ['view', 'manage'] },
    ],
  },
  {
    key: 'comercial',
    label: 'Comercial',
    description: 'Pedidos, orçamentos e documentos fiscais',
    items: [
      { key: 'sales', label: 'Pedidos de Venda', description: 'Listar, criar e alterar pedidos', actions: ['view', 'manage', 'delete'] },
      { key: 'budgets', label: 'Orçamentos', description: 'Listar, criar e converter orçamentos', actions: ['view', 'manage', 'delete'] },
      { key: 'nfe', label: 'Notas Fiscais (NFe)', description: 'Emissão e acompanhamento de NFe', actions: ['view', 'emit', 'cancel'] },
    ],
  },
  {
    key: 'financeiro',
    label: 'Financeiro',
    description: 'Títulos, contas bancárias, recibos e resultado',
    items: [
      {
        key: 'receivables',
        label: 'Contas a Receber',
        description: 'Títulos de entrada',
        actions: ['view', 'manage', 'pay', 'reverse', 'delete'],
      },
      {
        key: 'payables',
        label: 'Contas a Pagar',
        description: 'Títulos de saída',
        actions: ['view', 'manage', 'pay', 'reverse', 'delete'],
      },
      {
        key: 'bankAccounts',
        label: 'Extrato e Contas Bancárias',
        description: 'Saldos, extrato e transferências entre contas',
        actions: ['view', 'manage', 'transfer'],
      },
      { key: 'receipts', label: 'Recibos', description: 'Recibo avulso e recibo de pagamento', actions: ['view', 'manage'] },
      { key: 'dre', label: 'DRE', description: 'Demonstrativo de resultado', actions: ['view'] },
      { key: 'costCenters', label: 'Centros de Custo', description: 'Estrutura de centros de custo', actions: ['view', 'manage'] },
      { key: 'clientCredits', label: 'Crédito em Conta do Cliente', description: 'Saldo em haver e abatimentos', actions: ['view', 'manage'] },
      {
        key: 'financeSettings',
        label: 'Formas de Pagamento e Plano de Contas',
        description: 'Configurações financeiras da empresa',
        actions: ['view', 'manage'],
      },
    ],
  },
  {
    key: 'relatorios',
    label: 'Relatórios',
    description: 'Consultas analíticas',
    items: [
      { key: 'reports.commercial', label: 'Relatório Comercial', description: 'Visão estratégica de vendas e clientes', actions: ['view'] },
      { key: 'reports.sales', label: 'Relatório de Vendas', description: 'Vendas por período', actions: ['view'] },
      { key: 'reports.products', label: 'Relatório de Produtos', description: 'Produtos mais vendidos', actions: ['view'] },
      { key: 'reports.financial', label: 'Relatório Financeiro', description: 'Contas a pagar e a receber', actions: ['view'] },
      { key: 'reports.bankStatement', label: 'Razão Bancário', description: 'Extrato consolidado por conta', actions: ['view'] },
      { key: 'reports.dre', label: 'Relatório de DRE', description: 'Resultado por competência', actions: ['view'] },
      { key: 'reports.cheques', label: 'Relatório de Cheques', description: 'Cheques recebidos e a compensar', actions: ['view'] },
    ],
  },
  {
    key: 'configuracoes',
    label: 'Configurações',
    description: 'Ajustes da empresa e do sistema',
    items: [
      { key: 'settings.company', label: 'Perfil da Empresa', description: 'Razão social, endereço e logo', actions: ['view', 'manage'] },
      { key: 'settings.team', label: 'Equipe e Permissões', description: 'Convidar usuários e definir acessos', actions: ['view', 'manage'] },
      { key: 'settings.apps', label: 'Aplicativos', description: 'Integrações externas', actions: ['view', 'manage'] },
      { key: 'settings.nfe', label: 'Configuração de NFe', description: 'Certificado e ambiente de emissão', actions: ['view', 'manage'] },
      { key: 'settings.saleStatuses', label: 'Status de Venda', description: 'Etapas do fluxo de pedidos', actions: ['view', 'manage'] },
    ],
  },
];

/** Todas as chaves válidas, na ordem do catálogo */
export const ALL_PERMISSIONS = PERMISSION_BLOCKS.flatMap((block) =>
  block.items.flatMap((item) => item.actions.map((action) => `${item.key}.${action}`)),
);

const PERMISSION_SET = new Set(ALL_PERMISSIONS);

export function isValidPermission(key) {
  return PERMISSION_SET.has(key);
}

/**
 * Normaliza uma lista vinda do cliente: descarta chaves desconhecidas/duplicadas
 * e garante que toda ação de escrita venha acompanhada do respectivo `view`.
 */
export function normalizePermissions(keys) {
  const granted = new Set();

  for (const key of Array.isArray(keys) ? keys : []) {
    if (typeof key !== 'string' || !PERMISSION_SET.has(key)) continue;
    granted.add(key);

    const lastDot = key.lastIndexOf('.');
    const resource = key.slice(0, lastDot);
    const action = key.slice(lastDot + 1);
    if (ACTIONS_IMPLYING_VIEW.includes(action) && PERMISSION_SET.has(`${resource}.view`)) {
      granted.add(`${resource}.view`);
    }
  }

  // Mantém a ordem do catálogo — facilita diffs e leitura direta no banco
  return ALL_PERMISSIONS.filter((key) => granted.has(key));
}
