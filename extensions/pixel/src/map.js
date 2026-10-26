// Maps Shopify standard customer events to Hanzo's nine commerce events and
// builds the body for Hanzo's first-party stream (POST api.hanzo.ai/v1/event).
// Pure: no globals, no I/O, so node:test runs it directly.

export const endpoint = 'https://api.hanzo.ai/v1/event';
export const library = 'hanzo-shopify';
export const version = '0.1.0';

// Shopify standard event -> Hanzo event.
// https://shopify.dev/docs/api/web-pixels-api/standard-events
export const names = Object.freeze({
  page_viewed: 'page_view',
  product_viewed: 'product_view',
  collection_viewed: 'collection_view',
  search_submitted: 'search',
  product_added_to_cart: 'cart_add',
  product_removed_from_cart: 'cart_remove',
  cart_viewed: 'cart_view',
  checkout_started: 'checkout_start',
  checkout_completed: 'purchase',
});

// Answer engines, by referrer host or by the utm_source they stamp on links.
const engines = [
  ['chatgpt.com', 'chatgpt'],
  ['chat.openai.com', 'chatgpt'],
  ['perplexity.ai', 'perplexity'],
  ['gemini.google.com', 'gemini'],
  ['copilot.microsoft.com', 'copilot'],
  ['claude.ai', 'claude'],
];

// engine names the answer engine a visit came from, or '' for none.
export function engine(referrer, source) {
  for (const value of [host(referrer), String(source || '').toLowerCase()]) {
    if (!value) continue;
    for (const [domain, name] of engines) {
      if (value === domain || value.endsWith('.' + domain)) return name;
    }
  }
  return '';
}

function host(href) {
  try {
    return new URL(href).hostname.toLowerCase();
  } catch {
    return '';
  }
}

// grants spells Shopify's consent snapshot the way /v1/event reads it: a
// comma list of analytics and marketing. Missing fields are denials.
export function grants(privacy) {
  const p = privacy || {};
  const out = [];
  if (p.analyticsProcessingAllowed === true) out.push('analytics');
  if (p.marketingAllowed === true) out.push('marketing');
  return out.join(',');
}

function utm(search) {
  const q = new URLSearchParams(search || '');
  return {
    source: q.get('utm_source') || '',
    medium: q.get('utm_medium') || '',
    campaign: q.get('utm_campaign') || '',
    term: q.get('utm_term') || '',
    content: q.get('utm_content') || '',
  };
}

function money(m) {
  const n = Number(m && m.amount);
  return Number.isFinite(n) ? n : 0;
}

// detail pulls the commerce fields one event carries.
function detail(name, data) {
  const d = data || {};
  switch (name) {
    case 'product_viewed': {
      const v = d.productVariant || {};
      return {
        productId: (v.product && v.product.id) || '',
        revenue: money(v.price),
        currency: (v.price && v.price.currencyCode) || '',
        properties: {variant: v.id || '', sku: v.sku || ''},
      };
    }
    case 'collection_viewed':
      return {properties: {collection: (d.collection && d.collection.id) || ''}};
    case 'search_submitted':
      return {properties: {query: (d.searchResult && d.searchResult.query) || ''}};
    case 'product_added_to_cart':
    case 'product_removed_from_cart': {
      const line = d.cartLine || {};
      const v = line.merchandise || {};
      const total = (line.cost && line.cost.totalAmount) || {};
      return {
        productId: (v.product && v.product.id) || '',
        quantity: Number(line.quantity) > 0 ? Math.floor(Number(line.quantity)) : 0,
        revenue: money(total),
        currency: total.currencyCode || '',
        properties: {variant: v.id || ''},
      };
    }
    case 'cart_viewed': {
      const cart = d.cart || {};
      const total = (cart.cost && cart.cost.totalAmount) || {};
      return {
        quantity: Number(cart.totalQuantity) > 0 ? Math.floor(Number(cart.totalQuantity)) : 0,
        revenue: money(total),
        currency: total.currencyCode || '',
      };
    }
    case 'checkout_started':
    case 'checkout_completed': {
      const c = d.checkout || {};
      const out = {
        revenue: money(c.totalPrice),
        currency: (c.totalPrice && c.totalPrice.currencyCode) || c.currencyCode || '',
        properties: {},
      };
      if (name === 'checkout_completed') {
        // The order webhook and Admin API are the record of a sale; this one
        // is a browser observation.
        out.properties = {order: (c.order && c.order.id) || '', advisory: true};
      }
      return out;
    }
    default:
      return {};
  }
}

// event turns one Shopify customer event into one /v1/event object, or null
// when it must not be sent: an unmapped name, or no analytics consent.
export function event(e, privacy) {
  const name = names[e && e.name];
  if (!name) return null;
  const consent = grants(privacy);
  if (!consent.split(',').includes('analytics')) return null;

  const doc = (e.context && e.context.document) || {};
  const loc = doc.location || {};
  const referrer = doc.referrer || '';
  const tags = utm(loc.search);
  const more = detail(e.name, e.data);
  const ai = engine(referrer, tags.source);

  const out = {
    messageId: e.id || '',
    type: name === 'page_view' ? 'pageview' : 'event',
    event: name,
    timestamp: e.timestamp || '',
    anonymousId: e.clientId || '',
    url: loc.href || '',
    path: loc.pathname || '',
    referrer,
    utm: tags,
    product: 'site',
    site: loc.host || '',
    library,
    libraryVersion: version,
    properties: {consent, platform: 'shopify', ...(more.properties || {})},
  };
  if (ai) out.properties.engine = ai;
  if (more.productId) out.productId = more.productId;
  if (more.quantity) out.quantity = more.quantity;
  if (more.revenue) out.revenue = more.revenue;
  if (more.currency) out.currency = more.currency;
  return out;
}

// request is the fetch a sandboxed worker can make for one event: a simple
// POST (text/plain, no custom header, so no CORS preflight) with the
// publishable key on the query, which /v1/event reads as ?ingest_key=.
export function request(body, key) {
  if (!body || typeof key !== 'string' || !/^pk-[A-Za-z0-9_-]+$/.test(key)) return null;
  return {
    url: endpoint + '?ingest_key=' + encodeURIComponent(key),
    init: {
      method: 'POST',
      body: JSON.stringify({batch: [body]}),
      keepalive: true,
      headers: {'content-type': 'text/plain;charset=UTF-8'},
    },
  };
}
