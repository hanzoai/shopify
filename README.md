# Hanzo for Shopify

The Shopify app that connects a merchant's store to Hanzo: marketing,
analytics, insights, SEO and AEO run on a normalized copy of the store in
Hanzo Commerce. The merchant stays on Shopify.

This repository is the client half and has no server:

| Path | What it is |
| - | - |
| `shopify.app.toml` | App configuration: scopes (each explained), webhooks, URLs |
| `extensions/pixel` | Web pixel: Shopify's standard events → Hanzo's nine commerce events, sent to `api.hanzo.ai/v1/event` |
| `extensions/theme` | App embed (head): Product structured data and a Google site verification tag, Liquid only |
| `extensions/action` | Flow action "Send customer to Hanzo" |
| `extensions/trigger` | Flow trigger "Hanzo campaign sent" |
| `home/` | App Home: one static page on App Bridge and Polaris web components |

Everything server-side lives in [hanzoai/commerce](https://github.com/hanzoai/commerce),
package `source/shopify`, mounted at `https://api.hanzo.ai/v1/source/shopify/`:
session token verification, token exchange, webhooks, Flow, the IAM link,
bulk backfill, reconcile, consent and marketing-activity write-backs,
billing. See that repository's `LLM.md`, section "Shopify source".

## What the merchant sees

1. Installs Hanzo from Shopify. Scopes are granted at install (Shopify
   managed installation); there is no OAuth redirect.
2. Opens the app. The App Home shows the store, a **Connect Hanzo account**
   button, the latest backfill per kind, the pixel, the theme embed link,
   consent rules and the plan.
3. **Connect Hanzo account** opens the ordinary Hanzo sign-in (hanzo.id) in
   the top frame. An org admin signs in; the store is bound to that org
   and a bulk backfill starts. The page returns to the app.
4. Pastes the org's publishable `pk-` ingest key to turn on the pixel, and
   follows the theme editor link to turn on the app embed.

Marketing goes only to customers whose Shopify email consent is
`SUBSCRIBED`. The pixel sends nothing unless Shopify's own consent says
analytics is allowed.

## Develop

Node 20 or newer. One dependency, pinned in `package-lock.json`.

```sh
npm ci --ignore-scripts
npm test                 # node --test, no network, no Shopify account
npm run build            # dist/: the App Home with the client id written in
```

`npm run build` refuses to run until `client_id` in `shopify.app.toml` is
set (step 3 below).

## Register (owner, once)

KMS paths are named here; values never go in this repository, an env file,
CI settings or shell history.

1. **Partner account.** Sign up at <https://www.shopify.com/partners> with
   the Hanzo company account and create (or open) the Hanzo AI Partner
   organization. Note its numeric id: the number in
   `https://partners.shopify.com/<id>/...`.
2. **Create the app** in the Shopify Dev Dashboard from that organization.
   Name it `Hanzo`. Set the emergency developer contact
   (Partner Dashboard → Settings).
3. **Link this repository to it.** On your own machine, with Shopify CLI
   installed there: `shopify app config link`, pick the app. That writes
   `client_id` into `shopify.app.toml`; commit it (the client id is
   public).
4. **Store the credentials in KMS** (kms.hanzo.ai, org `hanzo`):
   - `orgs/hanzo/shopify/CLIENT_ID`: the app's client id.
   - `orgs/hanzo/shopify/CLIENT_SECRET`: the app's client secret. It
     verifies session tokens and signs every webhook and Flow request.
     After a rotation Shopify can take up to an hour to sign with the new
     secret; failed deliveries are retried for about 4 hours.
5. **Partner API client** for billing state: in the Partner Dashboard,
   create a Partner API client with the **Manage apps** permission. Store:
   - `orgs/hanzo/shopify/PARTNER_TOKEN`: its access token.
   - `orgs/hanzo/shopify/PARTNER_ORG`: the numeric organization id.
   - `orgs/hanzo/shopify/APP_ID`: `gid://shopify/App/<app id>`.
6. **IAM application** `hanzo-shopify` in Hanzo IAM (hanzo.id) with redirect
   URI `https://api.hanzo.ai/v1/source/shopify/callback`. Commerce signs
   merchants in with it to link a store.
7. **Serve the App Home.** `npm run build`, then publish `dist/` at
   `https://api.hanzo.ai/v1/source/shopify/app` with
   `Content-Security-Policy: frame-ancestors https://admin.shopify.com https://*.myshopify.com`.
8. **Deploy the app version**: `shopify app deploy` from this repository.
   That publishes the configuration, webhooks and all four extensions.

### First merchant: custom distribution

Distribution cannot be changed once chosen, so the custom-distribution
app is a **separate app** from the public one: repeat steps 2 to 8 for an
app named `Hanzo (custom)`.

1. Partner Dashboard → Apps → `Hanzo (custom)` → Distribution → **Custom
   distribution** → enter the store's `*.myshopify.com` domain (or a Plus
   organization) → generate the install link and send it to the merchant.
2. No App Store review. Shopify billing is not available to custom apps:
   the org is billed by Hanzo, and commerce leaves the entitlement alone.
3. A custom app on a merchant organization may declare `read_all_orders`
   without approval (step 4 of the public listing below does not apply).

One commerce deployment reads one `CLIENT_ID`/`CLIENT_SECRET` pair, so it
serves one of the two apps at a time.

### Public listing (App Store)

1. **Protected customer data, level 2.** Email marketing needs customer
   email (and name), which is level 2. Partner Dashboard → Apps → Hanzo →
   **API access requests** → **Protected customer data access** →
   **Request access** → select protected customer data and the **Email**
   and **Name** fields, with reasons (consent-gated email marketing and
   per-merchant analytics) → complete **Data protection details**. Level 2
   means: encryption at rest and in transit, access logging, separate test
   and production data, data protection agreements with merchants, and
   data protection reviews.
2. **`read_all_orders`** (orders older than 60 days, for backfill and
   lifetime value): Apps → Hanzo → **API access requests** → **Read all
   orders scope** → **Request access**, describe the use. After approval,
   add `read_all_orders` to `scopes` in `shopify.app.toml` with its comment
   and run `shopify app deploy`.
3. **Billing.** Public apps bill through Shopify App Pricing: define the
   plans in the app's pricing settings. Plan handles become the Hanzo
   entitlement (commerce reads the Partner API's `activeSubscription`).
   The App Home's plan button opens
   `https://admin.shopify.com/store/<store>/charges/hanzo/pricing_plans`.
   Shopify's revenue share is 0% on the first USD 1M of lifetime app
   revenue and 15% after, plus a 2.9% processing fee.
4. **Lighthouse.** The app may not lower the store's Lighthouse
   performance score by more than 10 points (weighted: home 17%, product
   40%, collection 43%). The theme embed renders server-side Liquid only
   and loads no script or stylesheet; the pixel runs in Shopify's worker
   sandbox. Measure before and after on a development store and keep the
   numbers with the submission.
5. **Listing**: privacy policy URL (required), 3 to 6 desktop screenshots at
   1600×900 including the App Home, support contact, and a description
   that claims only what the app does.
6. **Compliance webhooks** are already subscribed in `shopify.app.toml`
   (`customers/data_request`, `customers/redact`, `shop/redact`) and
   answer `401` to a bad HMAC, as review requires.
7. Submit for review from the Partner Dashboard.

## Scopes

| Scope | Feature |
| - | - |
| `read_products` | Catalog sync and product feeds |
| `write_customers` | Customer and consent sync (read), email consent write-back (write) |
| `read_orders` | Order sync, last 60 days until `read_all_orders` |
| `write_marketing_events` | One marketing activity per Hanzo campaign in Shopify Marketing |
| `write_pixels` | Turning on the web pixel with the org's ingest key |
| `read_customer_events` | Required by Shopify for an app web pixel |

## License

MIT
