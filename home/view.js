// view turns the status source/shopify answers into what the App Home shows.
// Pure, so node:test checks it without a browser.

export const api = 'https://api.hanzo.ai/v1/source/shopify';

const labels = {product: 'Products', customer: 'Customers', order: 'Orders'};

const modes = {
  bidirectional: 'Bidirectional (catalog, SKU stock, promos & orders)',
  ingest_only: 'Ingest only (Shopify → Hanzo)',
  publish_only: 'Publish only (Hanzo → Shopify)',
};

export function view(s) {
  const st = s || {};
  const linked = typeof st.org === 'string' && st.org !== '';
  const kinds = (Array.isArray(st.sync) ? st.sync : []).map((k) => {
    const name = labels[k.kind] || k.kind;
    const count = Number.isFinite(k.count) ? k.count : 0;
    const pushed = Number.isFinite(k.written) && k.written > 0 ? `, ${k.written} pushed` : '';
    return `${name}: ${String(k.status || 'unknown').toLowerCase()}, ${count} read${pushed}`;
  });
  const c = st.counters && typeof st.counters === 'object' ? st.counters : null;
  const counters = c ? [
    `Catalog: ${Number(c.products_read) || 0} ingested, ${Number(c.products_written) || 0} synced out`,
    `Inventory: ${Number(c.inventory_written) || 0} SKU stock updates pushed`,
    `Orders: ${Number(c.orders_read) || 0} ingested, ${Number(c.orders_written) || 0} fulfillments/refunds pushed`,
    `Customers & promos: ${Number(c.customers_read) || 0} customers, ${Number(c.coupons_written) || 0} coupons pushed`,
  ] : [];
  const modeLabel = modes[st.sync_mode] || st.sync_mode || 'bidirectional';
  const binding = linked && typeof st.source_id === 'string' && st.source_id !== ''
    ? `Store source ${st.source_id} · ${modeLabel}${st.stock_location_id ? ` · Location ${st.stock_location_id}` : ''}`
    : '';
  return {
    account: linked
      ? `${st.shop} is connected to the Hanzo org ${st.org}${st.source_id ? ` (${st.source_id})` : ''}.`
      : `${st.shop || 'This store'} is not connected to a Hanzo account yet.`,
    binding,
    connect: !linked,
    sync: kinds.length ? 'Latest backfill from Shopify:' : 'No backfill has run yet.',
    kinds,
    counters,
    pixel: st.pixel ? 'Pixel: on.' : 'Pixel: off.',
    embed: typeof st.embed === 'string' && st.embed.startsWith('https://') ? st.embed : '',
    plan: st.plan && st.plan.active
      ? `Plan: ${st.plan.handle}.`
      : 'No Shopify plan is active.',
    plans: typeof st.plans === 'string' && st.plans.startsWith('https://admin.shopify.com/') ? st.plans : '',
  };
}

// key reports whether a pasted ingest key has the publishable shape.
export function key(v) {
  return typeof v === 'string' && /^pk-[A-Za-z0-9_-]+$/.test(v.trim());
}
