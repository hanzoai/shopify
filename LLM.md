# hanzo/shopify

Client half of Hanzo for Shopify. No server: every URL in
`shopify.app.toml` and the Flow action points at
`https://api.hanzo.ai/v1/source/shopify/`, served by hanzoai/commerce
package `source/shopify` (its `LLM.md`, "Shopify source", is the server map).

- `extensions/pixel/src/map.js` is the whole pixel logic, pure and tested;
  `index.js` only wires Shopify's `register`. Nine events, nothing without
  analytics consent, body to `/v1/event` with `?ingest_key=pk-...` as a
  simple POST (the strict sandbox allows fetch only).
- `extensions/theme/blocks/hanzo.liquid`: app embed, `target: head`, no
  asset. Block handle `hanzo` is what commerce's theme-editor deep link
  names; renaming the file breaks that link.
- `home/`: App Home. App Bridge must load first from cdn.shopify.com,
  unbundled. `view.js` is pure (tested); `app.js` calls `/session`,
  `/link`, `/pixel` with `shopify.idToken()` as Bearer.
- `build.mjs` writes the client id from `shopify.app.toml` into the page and
  refuses an empty one.
- Handles that commerce hardcodes: app `hanzo`, Flow action
  `hanzo-send-customer`, trigger `hanzo-campaign-sent`, embed block `hanzo`.
- Tests: `npm test` (node:test). Deploy: `shopify app deploy` by the owner;
  the Shopify CLI is never a dependency here.
