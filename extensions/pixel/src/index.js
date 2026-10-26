// Hanzo web pixel: subscribes to the nine mapped Shopify standard events and
// sends each to Hanzo's first-party stream. Consent is read from Shopify's
// snapshot at load and kept current through visitorConsentCollected.
import {register} from '@shopify/web-pixels-extension';
import {names, event, request} from './map.js';

register(({analytics, init, customerPrivacy, settings}) => {
  let privacy = init.customerPrivacy;
  customerPrivacy.subscribe('visitorConsentCollected', (e) => {
    privacy = e.customerPrivacy;
  });

  for (const name of Object.keys(names)) {
    analytics.subscribe(name, (e) => {
      const r = request(event(e, privacy), settings.key);
      if (r) fetch(r.url, r.init).catch(() => {});
    });
  }
});
