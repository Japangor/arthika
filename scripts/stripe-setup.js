#!/usr/bin/env node
'use strict';
/**
 * Create Stripe products/prices for Arthika Pro.
 * Usage: STRIPE_SECRET_KEY=sk_live_… node scripts/stripe-setup.js
 */
const Stripe = require('stripe');
const key = process.env.STRIPE_SECRET_KEY;
if (!key) { console.error('Set STRIPE_SECRET_KEY'); process.exit(1); }
const stripe = new Stripe(key, { apiVersion: '2024-06-20', appInfo: { name: 'arthika-setup' } });
const APP = "arthika";
const PRODUCT = "Arthika Pro";
const DESC = "Ad-free NSE screener with full AI insights on arthika.rail24.in";
const KEYS = {"month": "ak_pro_month", "year": "ak_pro_year", "lifetime": "ak_pro_lifetime"};
const AMOUNTS = {"month": 14900, "year": 99900, "lifetime": 149900};

async function ensureProduct() {
  const found = await stripe.products.search({ query: `name:'${PRODUCT}' AND active:'true'`, limit: 1 });
  if (found.data[0]) return found.data[0];
  return stripe.products.create({ name: PRODUCT, description: DESC, metadata: { app: APP } });
}
async function ensurePrice(productId, kind) {
  const lookup = KEYS[kind];
  const listed = await stripe.prices.list({ lookup_keys: [lookup], active: true, limit: 1 });
  if (listed.data[0]) return listed.data[0];
  const params = {
    product: productId, currency: 'inr', unit_amount: AMOUNTS[kind], lookup_key: lookup,
    metadata: { app: APP, kind },
  };
  if (kind !== 'lifetime') params.recurring = { interval: kind === 'year' ? 'year' : 'month' };
  return stripe.prices.create(params);
}
(async () => {
  const product = await ensureProduct();
  console.log('product', product.id, product.name);
  for (const kind of ['month', 'year', 'lifetime']) {
    const p = await ensurePrice(product.id, kind);
    console.log(kind, KEYS[kind], p.id, p.unit_amount, p.currency);
  }
  console.log('Webhook URL: https://arthika.rail24.in/api/billing/webhook');
  console.log('Events: checkout.session.completed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted');
})().catch((e) => { console.error(e); process.exit(1); });
