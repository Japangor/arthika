'use strict';
const { attachUserToCheckoutParams, grantFromCheckoutSession, grantFromSubscription } = require('../auth/stripe-bridge');
const store = require('./store');

function cfg() {
  return global.__BILLING_CFG || {};
}

function stripeEnabled() {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

function getStripe() {
  if (!stripeEnabled()) return null;
  const Stripe = require('stripe');
  const c = cfg();
  return new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2024-06-20',
    appInfo: { name: c.appName || 'App', url: c.siteUrl },
  });
}

function site() {
  return (process.env.SITE_URL || cfg().siteUrl || '').replace(/\/+$/, '');
}

const PLANS = {
  month: { mode: 'subscription', interval: 'month' },
  year: { mode: 'subscription', interval: 'year' },
  lifetime: { mode: 'payment', interval: null },
};

async function ensureProduct(stripe) {
  const c = cfg();
  const found = await stripe.products.search({ query: `name:'${c.productName}' AND active:'true'`, limit: 1 });
  if (found.data[0]) return found.data[0];
  return stripe.products.create({
    name: c.productName,
    description: c.productDescription || `${c.productName} — ad-free Pro`,
    metadata: { app: c.appId },
  });
}

async function priceFor(kind) {
  const stripe = getStripe();
  if (!stripe) throw Object.assign(new Error('Billing is not configured'), { status: 503 });
  const c = cfg();
  const envMap = { month: 'STRIPE_PRICE_MONTHLY', year: 'STRIPE_PRICE_YEARLY', lifetime: 'STRIPE_PRICE_LIFETIME' };
  const pinned = process.env[envMap[kind]];
  if (pinned) return pinned;
  const lookup = c.lookupKeys[kind];
  const found = await stripe.prices.list({ lookup_keys: [lookup], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const product = await ensureProduct(stripe);
  const unit = c.amounts[kind];
  const params = {
    product: product.id,
    currency: 'inr',
    unit_amount: unit,
    lookup_key: lookup,
    metadata: { app: c.appId, kind },
  };
  if (kind !== 'lifetime') params.recurring = { interval: kind === 'year' ? 'year' : 'month' };
  const price = await stripe.prices.create(params);
  console.warn(`[stripe] Created ${lookup} = ${price.id}`);
  return price.id;
}

async function createCheckout({ user, plan }) {
  const stripe = getStripe();
  if (!stripe) throw Object.assign(new Error('Billing is not configured'), { status: 503 });
  if (!user?.id) throw Object.assign(new Error('Sign in required'), { status: 401 });
  const kind = ['month', 'year', 'lifetime'].includes(plan) ? plan : 'year';
  const price = await priceFor(kind);
  const c = cfg();
  let params = {
    mode: PLANS[kind].mode,
    line_items: [{ price, quantity: 1 }],
    customer_email: user.email,
    success_url: `${site()}/pricing/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site()}/pricing/?checkout=cancel`,
    allow_promotion_codes: true,
    metadata: { app: c.appId, kind },
  };
  if (kind !== 'lifetime') {
    params.subscription_data = { metadata: { app: c.appId, kind } };
  } else {
    params.payment_intent_data = { metadata: { app: c.appId, kind } };
  }
  params = attachUserToCheckoutParams(params, user, { appId: c.appId, kind });
  const session = await stripe.checkout.sessions.create(params);
  return session.url;
}

async function createPortal({ user }) {
  const stripe = getStripe();
  if (!stripe) throw Object.assign(new Error('Billing is not configured'), { status: 503 });
  if (!user?.stripe_customer) throw Object.assign(new Error('No subscription yet'), { status: 400 });
  const s = await stripe.billingPortal.sessions.create({
    customer: user.stripe_customer,
    return_url: `${site()}/account/`,
  });
  return s.url;
}

function isProToken(token) {
  return Boolean(store.getByToken(token));
}

async function syncSubscription(sub, emailHint, users) {
  const active = ['active', 'trialing', 'past_due'].includes(sub.status);
  const interval = sub.items?.data?.[0]?.price?.recurring?.interval;
  const lic = store.upsertLicense({
    email: emailHint || '',
    stripe_customer: String(sub.customer),
    stripe_subscription: sub.id,
    plan: active ? 'pro' : 'free',
    status: active ? sub.status : 'canceled',
    expires_at: sub.current_period_end ? sub.current_period_end * 1000 : null,
    external_id: `sub:${sub.id}`,
    source: 'stripe',
  });
  if (users) grantFromSubscription(users, sub, emailHint);
  return lic;
}

async function verifySession(sessionId, { users } = {}) {
  const stripe = getStripe();
  if (!stripe) throw Object.assign(new Error('Billing is not configured'), { status: 503 });
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== 'paid' && session.status !== 'complete') {
    throw Object.assign(new Error('Payment not completed'), { status: 400 });
  }
  const email = session.customer_email || session.customer_details?.email || '';
  const kind = session.metadata?.kind || 'year';
  let lic;
  if (session.mode === 'subscription' && session.subscription) {
    const sub = await stripe.subscriptions.retrieve(String(session.subscription));
    lic = await syncSubscription(sub, email, users);
  } else {
    lic = store.upsertLicense({
      email,
      stripe_customer: session.customer ? String(session.customer) : null,
      plan: 'pro',
      status: 'lifetime',
      expires_at: null,
      external_id: `stripe:${sessionId}`,
      source: 'stripe',
    });
    if (users) grantFromCheckoutSession(users, session, { lifetime: true });
  }
  return { pro: true, token: lic.token, plan: lic.plan, status: lic.status };
}

/** Without a signing secret the body proves nothing, so read the event back from Stripe by its ID. */
async function eventFromStripe(stripe, rawBody) {
  let id = '';
  try { id = String(JSON.parse(rawBody.toString('utf8')).id || ''); } catch { /* not JSON */ }
  if (!/^evt_\w+$/.test(id)) throw Object.assign(new Error('Unsigned webhook rejected'), { status: 400 });
  return stripe.events.retrieve(id);
}

async function handleWebhook(rawBody, signature, { users } = {}) {
  const stripe = getStripe();
  if (!stripe) throw Object.assign(new Error('Billing is not configured'), { status: 503 });
  const secret = process.env.STRIPE_WEBHOOK_SECRET || '';
  const event = secret
    ? stripe.webhooks.constructEvent(rawBody, signature, secret)
    : await eventFromStripe(stripe, rawBody);
  if (store.eventSeen(event.id)) return { duplicate: true };

  switch (event.type) {
    case 'checkout.session.completed': {
      const obj = event.data.object;
      if (obj.mode === 'subscription' && obj.subscription) {
        const sub = await stripe.subscriptions.retrieve(String(obj.subscription));
        await syncSubscription(sub, obj.customer_email || obj.customer_details?.email || '', users);
      } else if (obj.mode === 'payment' && (obj.payment_status === 'paid' || obj.status === 'complete')) {
        store.upsertLicense({
          email: obj.customer_email || obj.customer_details?.email || '',
          stripe_customer: obj.customer ? String(obj.customer) : null,
          plan: 'pro',
          status: 'lifetime',
          expires_at: null,
          external_id: `stripe:${obj.id}`,
          source: 'stripe',
        });
        // The return page may never load, so the webhook has to grant it too. Other apps share this
        // Stripe account: only our own purchases count.
        if (users && obj.metadata?.app === cfg().appId) grantFromCheckoutSession(users, obj, { lifetime: true });
      }
      break;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      await syncSubscription(event.data.object, '', users);
      break;
    default:
      break;
  }
  store.markEvent(event.id);
  return { ok: true };
}

module.exports = {
  stripeEnabled,
  createCheckout,
  createPortal,
  verifySession,
  handleWebhook,
  isProToken,
  getByToken: store.getByToken,
  priceFor,
};
