'use strict';
const express = require('express');
const billing = require('./stripe');
const store = require('./store');

function createRouter() {
  const router = express.Router();
  const c = () => global.__BILLING_CFG || {};

  router.get('/config', (_req, res) => {
    res.json({
      enabled: billing.stripeEnabled(),
      prices: c().labels || {},
      product: c().productName,
    });
  });

  router.post('/checkout', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim();
      const plan = String(req.body?.plan || 'year').trim();
      if (!email || !email.includes('@')) return res.status(400).json({ error: 'Valid email required' });
      const url = await billing.createCheckout({ email, plan });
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
      const out = await billing.verifySession(sessionId);
      res.json(out);
    } catch (e) {
      console.error('[billing/verify]', e.message);
      res.status(e.status || 500).json({ error: e.message || 'Verify failed' });
    }
  });

  router.get('/status', (req, res) => {
    const token =
      (req.headers.authorization && req.headers.authorization.replace(/^Bearer\s+/i, '')) ||
      req.query.token ||
      req.headers['x-pro-token'];
    const lic = store.getByToken(token);
    res.json({
      pro: Boolean(lic),
      plan: lic?.plan || 'free',
      status: lic?.status || null,
      expiresAt: lic?.expires_at || null,
    });
  });

  router.post('/portal', async (req, res) => {
    try {
      const token = String(req.body?.token || '');
      const url = await billing.createPortal({ token });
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
      const out = await billing.handleWebhook(req.body, req.headers['stripe-signature']);
      res.json(out);
    } catch (e) {
      console.error('[billing/webhook]', e.message);
      res.status(400).json({ error: e.message || 'Webhook error' });
    }
  });
}

module.exports = { createRouter, mountWebhook };
