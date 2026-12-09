'use strict';
const express = require('express');
const billing = require('./stripe');
const store = require('./store');

let authApi = null;
function setAuth(api) { authApi = api; }

function createRouter() {
  const router = express.Router();
  const c = () => (typeof global !== 'undefined' && global.__BILLING_CFG) || (typeof cfg !== 'undefined' ? cfg : {}) || {};

  router.get('/config', (_req, res) => {
    let labels = {};
    let product = '';
    try {
      const conf = require('./config');
      labels = conf.cfg?.labels || conf.labels || {};
      product = conf.cfg?.productName || conf.productName || '';
    } catch (_) {
      labels = (global.__BILLING_CFG && global.__BILLING_CFG.labels) || {};
      product = (global.__BILLING_CFG && global.__BILLING_CFG.productName) || '';
    }
    res.json({ enabled: billing.stripeEnabled(), prices: labels, product, accounts: true });
  });

  router.post('/checkout', async (req, res) => {
    try {
      const user = authApi && authApi.requireUser(req, res);
      if (!user) return;
      const plan = String((req.body && req.body.plan) || 'year').trim();
      const url = await billing.createCheckout({ user, plan });
      res.json({ url });
    } catch (e) {
      console.error('[billing/checkout]', e.message);
      res.status(e.status || 500).json({ error: e.message || 'Checkout failed' });
    }
  });

  router.get('/verify', async (req, res) => {
    try {
      const sessionId = String(req.query.session_id || '');
      if (!sessionId) return res.status(400).json({ error: 'session_id required' });
      res.json(await billing.verifySession(sessionId, { users: authApi && authApi.users }));
    } catch (e) {
      res.status(e.status || 500).json({ error: e.message || 'Verify failed' });
    }
  });

  router.get('/status', (req, res) => {
    const u = authApi && authApi.sessionUser && authApi.sessionUser(req);
    if (u) {
      return res.json({ pro: Boolean(u.pro), plan: u.plan || 'free', status: u.status || null, expiresAt: u.expires_at || null, account: true });
    }
    const token =
      (req.headers.authorization && String(req.headers.authorization).replace(/^Bearer\s+/i, '')) ||
      req.query.token ||
      req.headers['x-pro-token'];
    const lic = store.getByToken(token);
    res.json({ pro: Boolean(lic), plan: (lic && lic.plan) || 'free', status: (lic && lic.status) || null, expiresAt: (lic && lic.expires_at) || null, account: false });
  });

  router.post('/portal', async (req, res) => {
    try {
      const user = authApi && authApi.requireUser(req, res);
      if (!user) return;
      const url = await billing.createPortal({ user });
      res.json({ url });
    } catch (e) {
      res.status(e.status || 500).json({ error: e.message || 'Portal failed' });
    }
  });

  return router;
}

function mountWebhook(app) {
  app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    try {
      const out = await billing.handleWebhook(req.body, req.headers['stripe-signature'], { users: authApi && authApi.users });
      res.json(out);
    } catch (e) {
      console.error('[billing/webhook]', e.message);
      res.status(400).json({ error: e.message || 'Webhook error' });
    }
  });
}

module.exports = { createRouter, mountWebhook, setAuth };
