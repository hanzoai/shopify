// App Home glue. Every call carries a fresh Shopify session token from App
// Bridge; source/shopify verifies it and mints nothing the page can see.
import {api, view, key} from './view.js';

const $ = (id) => document.getElementById(id);

async function call(path, body) {
  const token = await shopify.idToken();
  const r = await fetch(api + path, {
    method: 'POST',
    headers: {authorization: 'Bearer ' + token, 'content-type': 'application/json'},
    body: JSON.stringify(body || {}),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || 'Hanzo is not reachable right now.');
  return data;
}

function fillList(el, rows) {
  if (!el) return;
  el.replaceChildren(...rows.map((t) => {
    const item = document.createElement('s-list-item');
    item.textContent = t;
    return item;
  }));
}

function show(status) {
  const v = view(status);
  $('account').textContent = v.account;
  if ($('binding')) {
    $('binding').textContent = v.binding;
    $('binding').hidden = !v.binding;
  }
  $('connect').hidden = !v.connect;
  $('sync').textContent = v.sync;
  fillList($('kinds'), v.kinds);
  fillList($('counters'), v.counters);
  $('pixel').textContent = v.pixel;
  $('embed').hidden = !v.embed;
  $('embed').onclick = () => open(v.embed, '_top');
  $('plan').textContent = v.plan;
  $('plans').hidden = !v.plans;
  $('plans').onclick = () => open(v.plans, '_top');
}

function fail(err) {
  const b = $('problem');
  b.textContent = err.message;
  b.hidden = false;
}

$('connect').onclick = async () => {
  try {
    const {url} = await call('/link');
    // Top-level navigation to the ordinary Hanzo IAM login; it returns here.
    open(url, '_top');
  } catch (err) {
    fail(err);
  }
};

$('save').onclick = async () => {
  const v = $('key').value || '';
  if (!key(v)) return fail(new Error('That is not a publishable pk- key.'));
  try {
    show(await call('/pixel', {key: v.trim()}));
  } catch (err) {
    fail(err);
  }
};

call('/session').then(show, fail);
