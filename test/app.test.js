import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, mkdirSync, writeFileSync, copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {build, id} from '../build.mjs';
import {view, key} from '../home/view.js';

const root = new URL('..', import.meta.url).pathname;
const toml = readFileSync(join(root, 'shopify.app.toml'), 'utf8');

test('every scope is explained by a comment naming its feature', () => {
  const scopes = /^scopes\s*=\s*"([^"]+)"/m.exec(toml)[1].split(',');
  assert.ok(scopes.length > 0);
  for (const s of scopes) {
    assert.match(toml, new RegExp(`^#\\s+${s}\\s+\\S`, 'm'), `scope ${s} has no comment`);
  }
  // A write scope implies its read scope; asking for both is not minimal.
  for (const s of scopes.filter((x) => x.startsWith('write_'))) {
    assert.ok(!scopes.includes('read_' + s.slice(6)), `${s} makes read_${s.slice(6)} redundant`);
  }
});

test('every URL points under the commerce source route', () => {
  const urls = toml.match(/https:\/\/[^"\s]+/g);
  assert.ok(urls.length >= 4);
  for (const u of urls) assert.ok(u.startsWith('https://api.hanzo.ai/v1/source/shopify/'), u);
  const flow = readFileSync(join(root, 'extensions/action/shopify.extension.toml'), 'utf8');
  assert.match(flow, /runtime_url = "https:\/\/api\.hanzo\.ai\/v1\/source\/shopify\/flow"/);
});

test('the privacy topics, uninstall and the paid order topic are subscribed', () => {
  for (const t of ['customers/data_request', 'customers/redact', 'shop/redact', 'app/uninstalled', 'orders/paid',
    'products/update', 'customers/update', 'customers_email_marketing_consent/update']) {
    assert.ok(toml.includes(`"${t}"`), t);
  }
  assert.match(toml, /api_version = "2026-10"/);
});

test('the build refuses a missing client id and writes it when present', () => {
  assert.throws(() => id('client_id = ""'), /client_id/);
  assert.throws(() => id('client_id = "not-hex"'), /client_id/);
  const dir = mkdtempSync(join(tmpdir(), 'shopify-'));
  mkdirSync(join(dir, 'home'));
  for (const f of ['index.html', 'app.js', 'view.js']) copyFileSync(join(root, 'home', f), join(dir, 'home', f));
  writeFileSync(join(dir, 'shopify.app.toml'), toml.replace('client_id = ""', 'client_id = "0123456789abcdef0123456789abcdef"'));
  build(dir, join(dir, 'dist'));
  const html = readFileSync(join(dir, 'dist', 'index.html'), 'utf8');
  assert.match(html, /content="0123456789abcdef0123456789abcdef"/);
  // App Bridge must be the first script, from Shopify's CDN.
  const first = /<script[^>]*src="([^"]+)"/.exec(html)[1];
  assert.equal(first, 'https://cdn.shopify.com/shopifycloud/app-bridge.js');
});

test('the App Home shows a connect button only when unlinked', () => {
  assert.equal(view({shop: 'a.myshopify.com', org: ''}).connect, true);
  const v = view({
    shop: 'a.myshopify.com', org: 'acme', pixel: true,
    sync: [{kind: 'product', status: 'COMPLETED', count: 57}],
    plan: {handle: 'pro_plan', active: true},
    plans: 'https://admin.shopify.com/store/a/charges/hanzo/pricing_plans',
    embed: 'javascript:alert(1)',
  });
  assert.equal(v.connect, false);
  assert.match(v.account, /acme/);
  assert.deepEqual(v.kinds, ['Products: completed, 57 read']);
  assert.equal(v.pixel, 'Pixel: on.');
  assert.equal(v.plan, 'Plan: pro_plan.');
  assert.equal(v.embed, '', 'a non-https embed link is never followed');
  assert.equal(view({plans: 'https://evil.example/'}).plans, '');
});

test('the App Home renders multi-store source_id, bidirectional sync mode and counters', () => {
  const v = view({
    shop: 'carbondistrict-eu.myshopify.com',
    org: 'carbon-district',
    source_id: 'shopify_carbondistrict-eu',
    sync_mode: 'bidirectional',
    stock_location_id: 'loc_eu_1',
    sync: [
      {kind: 'product', status: 'COMPLETED', count: 42, written: 8},
      {kind: 'order', status: 'COMPLETED', count: 19, written: 3},
    ],
    counters: {
      products_read: 42,
      products_written: 8,
      inventory_written: 15,
      orders_read: 19,
      orders_written: 3,
      customers_read: 110,
      coupons_written: 4,
    },
  });
  assert.equal(v.connect, false);
  assert.match(v.account, /carbon-district \(shopify_carbondistrict-eu\)/);
  assert.match(v.binding, /Store source shopify_carbondistrict-eu/);
  assert.match(v.binding, /Bidirectional/);
  assert.match(v.binding, /Location loc_eu_1/);
  assert.deepEqual(v.kinds, [
    'Products: completed, 42 read, 8 pushed',
    'Orders: completed, 19 read, 3 pushed',
  ]);
  assert.deepEqual(v.counters, [
    'Catalog: 42 ingested, 8 synced out',
    'Inventory: 15 SKU stock updates pushed',
    'Orders: 19 ingested, 3 fulfillments/refunds pushed',
    'Customers & promos: 110 customers, 4 coupons pushed',
  ]);
});

test('only publishable keys are accepted for the pixel', () => {
  assert.equal(key('pk-live-abc'), true);
  assert.equal(key('sk-live-abc'), false);
  assert.equal(key('pk-'), false);
});

test('the theme embed loads no script or stylesheet', () => {
  const liquid = readFileSync(join(root, 'extensions/theme/blocks/hanzo.liquid'), 'utf8');
  const schema = JSON.parse(/\{% schema %\}([\s\S]*)\{% endschema %\}/.exec(liquid)[1]);
  assert.equal(schema.target, 'head');
  assert.ok(!('javascript' in schema) && !('stylesheet' in schema));
  assert.ok(schema.name.length < 25);
  assert.ok(!/<script[^>]*src=/.test(liquid));
});
