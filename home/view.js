// view turns the status source/shopify answers into what the App Home shows.
// Pure, so node:test checks it without a browser.

export const api = 'https://api.hanzo.ai/v1/source/shopify';

const labels = {product: 'Products', customer: 'Customers', order: 'Orders'};

export function view(s) {
  const st = s || {};
  const linked = typeof st.org === 'string' && st.org !== '';
  const kinds = (Array.isArray(st.sync) ? st.sync : []).map((k) => {
    const name = labels[k.kind] || k.kind;
    const count = Number.isFinite(k.count) ? k.count : 0;
    return `${name}: ${String(k.status || 'unknown').toLowerCase()}, ${count} read`;
  });
  return {
    account: linked
      ? `${st.shop} is connected to the Hanzo org ${st.org}.`
      : `${st.shop || 'This store'} is not connected to a Hanzo account yet.`,
    connect: !linked,
    sync: kinds.length ? 'Latest backfill from Shopify:' : 'No backfill has run yet.',
    kinds,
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
