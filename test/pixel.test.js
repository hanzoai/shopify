import {test} from 'node:test';
import assert from 'node:assert/strict';
import {names, event, request, engine, grants} from '../extensions/pixel/src/map.js';

const yes = {analyticsProcessingAllowed: true, marketingAllowed: false, preferencesProcessingAllowed: false, saleOfDataAllowed: false};
const no = {analyticsProcessingAllowed: false, marketingAllowed: true, preferencesProcessingAllowed: true, saleOfDataAllowed: true};

function shaped(name, data, href = 'https://shop.example/products/a?utm_source=news&utm_campaign=fall', referrer = '') {
  return {
    id: 'sh-1',
    name,
    clientId: 'c-1',
    timestamp: '2026-10-26T10:00:00.000Z',
    context: {document: {referrer, location: {href, host: 'shop.example', pathname: new URL(href).pathname, search: new URL(href).search}}},
    data,
  };
}

test('maps exactly the nine contract events', () => {
  assert.deepEqual(Object.values(names).sort(), [
    'cart_add', 'cart_remove', 'cart_view', 'checkout_start', 'collection_view',
    'page_view', 'product_view', 'purchase', 'search',
  ]);
});

test('no analytics consent sends nothing, whatever else is allowed', () => {
  for (const name of Object.keys(names)) {
    assert.equal(event(shaped(name, {}), no), null);
    assert.equal(event(shaped(name, {}), undefined), null);
    assert.equal(event(shaped(name, {}), {}), null);
  }
});

test('page_viewed becomes a pageview with utm, url and consent snapshot', () => {
  const e = event(shaped('page_viewed', {}), yes);
  assert.equal(e.type, 'pageview');
  assert.equal(e.event, 'page_view');
  assert.equal(e.anonymousId, 'c-1');
  assert.equal(e.utm.source, 'news');
  assert.equal(e.utm.campaign, 'fall');
  assert.equal(e.path, '/products/a');
  assert.equal(e.properties.consent, 'analytics');
});

test('product_viewed carries product, price and currency', () => {
  const e = event(shaped('product_viewed', {
    productVariant: {id: 'v1', sku: 'S1', price: {amount: 56, currencyCode: 'CAD'}, product: {id: 'p1', title: 'T'}},
  }), yes);
  assert.equal(e.event, 'product_view');
  assert.equal(e.productId, 'p1');
  assert.equal(e.revenue, 56);
  assert.equal(e.currency, 'CAD');
  assert.equal(e.properties.variant, 'v1');
});

test('cart_add and cart_remove carry the line', () => {
  const line = {cartLine: {quantity: 2, cost: {totalAmount: {amount: 20, currencyCode: 'USD'}}, merchandise: {id: 'v2', product: {id: 'p2'}}}};
  const add = event(shaped('product_added_to_cart', line), yes);
  const rem = event(shaped('product_removed_from_cart', line), yes);
  assert.equal(add.event, 'cart_add');
  assert.equal(rem.event, 'cart_remove');
  assert.equal(add.quantity, 2);
  assert.equal(add.productId, 'p2');
});

test('purchase is marked advisory and names the order', () => {
  const e = event(shaped('checkout_completed', {checkout: {totalPrice: {amount: 99.5, currencyCode: 'EUR'}, order: {id: 'o1'}}}), yes);
  assert.equal(e.event, 'purchase');
  assert.equal(e.revenue, 99.5);
  assert.equal(e.properties.advisory, true);
  assert.equal(e.properties.order, 'o1');
});

test('search and collection carry their subject', () => {
  assert.equal(event(shaped('search_submitted', {searchResult: {query: 'boots'}}), yes).properties.query, 'boots');
  assert.equal(event(shaped('collection_viewed', {collection: {id: 'c9'}}), yes).properties.collection, 'c9');
});

test('unmapped Shopify events are dropped', () => {
  assert.equal(event(shaped('alert_displayed', {}), yes), null);
  assert.equal(event(shaped('payment_info_submitted', {}), yes), null);
});

test('answer engines are a referrer dimension', () => {
  assert.equal(engine('https://chatgpt.com/', ''), 'chatgpt');
  assert.equal(engine('https://www.perplexity.ai/search', ''), 'perplexity');
  assert.equal(engine('https://gemini.google.com/app', ''), 'gemini');
  assert.equal(engine('https://copilot.microsoft.com/', ''), 'copilot');
  assert.equal(engine('https://claude.ai/chat', ''), 'claude');
  assert.equal(engine('', 'chatgpt.com'), 'chatgpt');
  assert.equal(engine('https://notchatgpt.com/', ''), '');
  assert.equal(engine('https://www.google.com/', ''), '');
  const e = event(shaped('page_viewed', {}, 'https://shop.example/', 'https://chatgpt.com/'), yes);
  assert.equal(e.properties.engine, 'chatgpt');
});

test('grants spells only what Shopify allowed', () => {
  assert.equal(grants({analyticsProcessingAllowed: true, marketingAllowed: true}), 'analytics,marketing');
  assert.equal(grants({analyticsProcessingAllowed: 'yes'}), '');
});

test('request needs a publishable key and makes a simple POST', () => {
  const body = event(shaped('page_viewed', {}), yes);
  assert.equal(request(body, ''), null);
  assert.equal(request(body, 'sk-secret'), null);
  assert.equal(request(body, 'pk-a"b'), null);
  assert.equal(request(null, 'pk-live-abc'), null);
  const r = request(body, 'pk-live-abc');
  assert.equal(r.url, 'https://api.hanzo.ai/v1/event?ingest_key=pk-live-abc');
  assert.equal(r.init.method, 'POST');
  assert.equal(r.init.headers['content-type'], 'text/plain;charset=UTF-8');
  assert.deepEqual(JSON.parse(r.init.body).batch[0].event, 'page_view');
});

test('the pixel bundle stays tiny', async () => {
  const {statSync} = await import('node:fs');
  const size = statSync(new URL('../extensions/pixel/src/map.js', import.meta.url)).size +
    statSync(new URL('../extensions/pixel/src/index.js', import.meta.url)).size;
  assert.ok(size < 10 * 1024, `pixel source is ${size} bytes`);
});
