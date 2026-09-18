/**
 * Catálogo de aplicativos externos disponíveis para instalação.
 *
 * O catálogo vive em código (não no banco): adicionar um app novo é adicionar uma
 * entrada aqui. Os campos de credencial e de configuração são declarativos — o
 * frontend renderiza o formulário a partir deles e o service valida o payload
 * contra eles, então nenhum dos dois precisa conhecer cada app individualmente.
 *
 * Tipos de campo aceitos: 'text' | 'secret' | 'boolean' | 'number' | 'select'.
 * Campos 'secret' nunca voltam ao frontend — só o flag de "já configurado".
 */

export const APP_CATEGORIES = [
  { key: 'ECOMMERCE', label: 'E-commerce' },
  { key: 'MARKETPLACE', label: 'Marketplaces' },
  { key: 'PAGAMENTOS', label: 'Pagamentos' },
  { key: 'LOGISTICA', label: 'Logística' },
];

export const APP_CATALOG = [
  {
    key: 'shopify',
    name: 'Shopify',
    category: 'ECOMMERCE',
    available: true,
    initials: 'SH',
    brandColor: '#95BF47',
    tagline: 'Importe pedidos da sua loja e mantenha o estoque sincronizado',
    description:
      'Conecte sua loja Shopify ao ERP para trazer os pedidos aprovados como vendas, criar automaticamente os clientes que ainda não existem no cadastro e devolver o saldo de estoque do ERP para a vitrine.',
    highlights: [
      'Pedidos da loja entram como vendas no ERP',
      'Clientes novos são criados a partir dos dados do pedido',
      'Saldo de estoque do ERP publicado de volta na loja',
    ],
    docsUrl: 'https://shopify.dev/docs/api/admin-rest',
    setupHint:
      'No admin da Shopify, vá em Configurações > Apps e canais de vendas > Desenvolver apps, crie um app privado e copie o Admin API access token.',
    credentialFields: [
      {
        key: 'shopDomain',
        label: 'Domínio da loja',
        type: 'text',
        required: true,
        placeholder: 'minhaloja.myshopify.com',
        help: 'Domínio interno da loja, terminado em .myshopify.com',
      },
      {
        key: 'adminAccessToken',
        label: 'Admin API access token',
        type: 'secret',
        required: true,
        placeholder: 'shpat_...',
        help: 'Token do app privado criado no admin da Shopify',
      },
      {
        key: 'apiVersion',
        label: 'Versão da API',
        type: 'text',
        required: false,
        placeholder: '2024-10',
        help: 'Deixe em branco para usar a versão padrão da integração',
      },
    ],
    settingFields: [
      {
        key: 'importOrders',
        label: 'Importar pedidos automaticamente',
        type: 'boolean',
        default: true,
        help: 'Pedidos pagos na loja viram vendas no ERP',
      },
      {
        key: 'createMissingClients',
        label: 'Cadastrar clientes novos',
        type: 'boolean',
        default: true,
        help: 'Cria o cliente no ERP quando o comprador ainda não existe',
      },
      {
        key: 'syncStock',
        label: 'Enviar estoque para a loja',
        type: 'boolean',
        default: false,
        help: 'Publica o saldo do ERP nos produtos da Shopify',
      },
      {
        key: 'orderFinancialStatus',
        label: 'Importar pedidos com situação',
        type: 'select',
        default: 'paid',
        options: [
          { value: 'paid', label: 'Somente pagos' },
          { value: 'authorized', label: 'Pagos ou autorizados' },
          { value: 'any', label: 'Qualquer situação' },
        ],
      },
    ],
    costFields: [
      {
        key: 'feeBase',
        label: 'Base de cálculo da taxa',
        type: 'select',
        default: 'total',
        options: [
          { value: 'total', label: 'Total do pedido (com frete)' },
          { value: 'products', label: 'Somente os produtos' },
        ],
      },
      {
        key: 'gatewayFeePercent',
        label: 'Taxa de gateway externo (%)',
        type: 'number',
        default: 0,
        help: 'Percentual que a Shopify cobra por pedido quando o checkout não é o Shopify Payments. Varia por plano: 2% no Basic, 1% no Shopify, 0,6% no Advanced, 0,2% no Plus.',
      },
      {
        key: 'feeFixed',
        label: 'Custo fixo por pedido (R$)',
        type: 'number',
        default: 0,
      },
    ],
  },
  {
    key: 'appmax',
    name: 'Appmax',
    category: 'PAGAMENTOS',
    available: true,
    initials: 'AP',
    brandColor: '#0F62FE',
    tagline: 'Receba os pedidos aprovados no checkout da Appmax',
    description:
      'Integração com a plataforma de checkout e pagamentos Appmax. Os pedidos aprovados são lançados como vendas no ERP, com o valor recebido registrado no financeiro conforme a forma de pagamento escolhida.',
    highlights: [
      'Pedidos aprovados viram vendas com o financeiro já lançado',
      'Estornos e cancelamentos atualizam a venda no ERP',
      'Ambiente de sandbox para testar antes de ir ao ar',
    ],
    docsUrl: 'https://docs.appmax.com.br/',
    setupHint:
      'No painel da Appmax, acesse Integrações > API e gere um access token para a sua conta. Depois cadastre a URL de webhook mostrada abaixo, porque a API da Appmax só consulta pedido por id — sem o webhook nenhum pedido chega.',
    // A Appmax não tem endpoint de listagem: os pedidos só chegam por push
    requiresWebhook: true,
    credentialFields: [
      {
        key: 'accessToken',
        label: 'Access token',
        type: 'secret',
        required: true,
        placeholder: 'Token gerado no painel da Appmax',
      },
    ],
    settingFields: [
      {
        key: 'environment',
        label: 'Ambiente',
        type: 'select',
        default: 'sandbox',
        options: [
          { value: 'sandbox', label: 'Sandbox (testes)' },
          { value: 'production', label: 'Produção' },
        ],
      },
      {
        key: 'importApprovedOrders',
        label: 'Importar pedidos aprovados',
        type: 'boolean',
        default: true,
      },
      {
        key: 'registerFinancialEntry',
        label: 'Lançar recebimento no financeiro',
        type: 'boolean',
        default: true,
        help: 'Cria a conta a receber já baixada quando o pedido é aprovado',
      },
    ],
    costFields: [
      {
        key: 'feeBase',
        label: 'Base de cálculo da taxa',
        type: 'select',
        default: 'total',
        options: [
          { value: 'total', label: 'Total do pedido (com frete)' },
          { value: 'products', label: 'Somente os produtos' },
        ],
      },
      {
        key: 'feePercent',
        label: 'Taxa por pedido aprovado (%)',
        type: 'number',
        default: 0,
        help: 'Percentual negociado com a Appmax sobre o valor do pedido',
      },
      {
        key: 'feeFixed',
        label: 'Custo fixo por transação (R$)',
        type: 'number',
        default: 0,
        help: 'Valor fixo cobrado por transação, se houver',
      },
    ],
  },
  {
    key: 'yampi',
    name: 'Yampi',
    category: 'ECOMMERCE',
    available: true,
    initials: 'YA',
    brandColor: '#7B3FE4',
    tagline: 'Pedidos do checkout Yampi com o custo da plataforma no pedido',
    description:
      'Integração com o checkout da Yampi (API Dooki). Traz os pedidos pagos para o ERP e aplica a taxa do seu plano sobre cada pedido, para o custo da plataforma entrar no cálculo da margem.',
    highlights: [
      'Pedidos pagos no checkout viram vendas no ERP',
      'Taxa do plano aplicada por pedido',
      'Funciona com o checkout transparente sobre a loja Shopify',
    ],
    docsUrl: 'https://docs.yampi.com.br/',
    setupHint:
      'No painel da Yampi, vá em Configurações > Credenciais da API para pegar o alias da loja, o User-Token e o User-Secret-Key.',
    credentialFields: [
      {
        key: 'alias',
        label: 'Alias da loja',
        type: 'text',
        required: true,
        placeholder: 'minhaloja',
        help: 'Identificador da loja usado na URL da API: api.dooki.com.br/v2/{alias}',
      },
      {
        key: 'userToken',
        label: 'User-Token',
        type: 'secret',
        required: true,
      },
      {
        key: 'userSecretKey',
        label: 'User-Secret-Key',
        type: 'secret',
        required: true,
      },
    ],
    settingFields: [
      {
        key: 'importOrders',
        label: 'Importar pedidos automaticamente',
        type: 'boolean',
        default: true,
      },
      {
        key: 'createMissingClients',
        label: 'Cadastrar clientes novos',
        type: 'boolean',
        default: true,
      },
    ],
    costFields: [
      {
        key: 'feeBase',
        label: 'Base de cálculo da taxa',
        type: 'select',
        default: 'total',
        options: [
          { value: 'total', label: 'Total do pedido (com frete)' },
          { value: 'products', label: 'Somente os produtos' },
        ],
      },
      {
        key: 'feePercent',
        label: 'Taxa por pedido pago (%)',
        type: 'number',
        default: 0,
        help: 'Percentual do seu plano Yampi. Hoje: 2,5% no Basic, 2% no Starter e 1,5% no Pro.',
      },
      {
        key: 'feeFixed',
        label: 'Custo fixo por pedido (R$)',
        type: 'number',
        default: 0,
      },
    ],
  },
  {
    key: 'mercado-livre',
    name: 'Mercado Livre',
    category: 'MARKETPLACE',
    available: false,
    initials: 'ML',
    brandColor: '#FFD100',
    tagline: 'Anúncios, pedidos e estoque do maior marketplace do país',
    description:
      'Integração com o Mercado Livre para sincronizar anúncios, importar pedidos e manter o estoque alinhado entre o ERP e o marketplace.',
    highlights: [],
    credentialFields: [],
    settingFields: [],
  },
  {
    key: 'nuvemshop',
    name: 'Nuvemshop',
    category: 'ECOMMERCE',
    available: false,
    initials: 'NS',
    brandColor: '#2C6EF2',
    tagline: 'Pedidos e catálogo da sua loja Nuvemshop',
    description:
      'Integração com a Nuvemshop para importar pedidos, sincronizar catálogo e devolver o saldo de estoque do ERP para a loja.',
    highlights: [],
    credentialFields: [],
    settingFields: [],
  },
  {
    key: 'melhor-envio',
    name: 'Melhor Envio',
    category: 'LOGISTICA',
    available: false,
    initials: 'ME',
    brandColor: '#0FBE7C',
    tagline: 'Cotação de frete e etiquetas de envio',
    description:
      'Integração com o Melhor Envio para cotar frete no pedido de venda, gerar etiquetas e acompanhar o rastreio das entregas.',
    highlights: [],
    credentialFields: [],
    settingFields: [],
  },
];

const CATALOG_BY_KEY = new Map(APP_CATALOG.map((app) => [app.key, app]));

export function findApp(appKey) {
  return CATALOG_BY_KEY.get(appKey) || null;
}

/**
 * Configurações e custos são declarados separados só para a UI agrupar em cards
 * distintos — no armazenamento os dois viram um único objeto `settings`.
 */
export function configFields(app) {
  return [...(app.settingFields || []), ...(app.costFields || [])];
}

/** Valores padrão das configurações declaradas no catálogo */
export function defaultSettings(app) {
  const defaults = {};
  for (const field of configFields(app)) {
    if (field.default !== undefined) defaults[field.key] = field.default;
  }
  return defaults;
}
