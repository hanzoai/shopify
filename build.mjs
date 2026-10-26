// Builds the App Home into dist/: the three files in home/, with the app's
// client id from shopify.app.toml written into the shopify-api-key meta tag.
// The client id is public; the client secret never leaves KMS.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {join, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

export function id(toml) {
  const m = /^client_id\s*=\s*"([^"]*)"\s*$/m.exec(toml);
  const v = m ? m[1] : '';
  if (!/^[a-f0-9]{32}$/.test(v)) {
    throw new Error('shopify.app.toml has no client_id; run `shopify app config link` first');
  }
  return v;
}

export function build(root, out) {
  const client = id(readFileSync(join(root, 'shopify.app.toml'), 'utf8'));
  mkdirSync(out, {recursive: true});
  const html = readFileSync(join(root, 'home', 'index.html'), 'utf8');
  writeFileSync(join(out, 'index.html'), html.replace('%SHOPIFY_API_KEY%', client));
  for (const f of ['app.js', 'view.js']) {
    writeFileSync(join(out, f), readFileSync(join(root, 'home', f)));
  }
  return client;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = dirname(fileURLToPath(import.meta.url));
  build(root, join(root, 'dist'));
}
