'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function dataDir() {
  const d = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function dbPath() {
  return path.join(dataDir(), 'billing.json');
}

function load() {
  const p = dbPath();
  if (!fs.existsSync(p)) return { licenses: {}, events: {} };
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return { licenses: {}, events: {} };
  }
}

function save(db) {
  const p = dbPath();
  const tmp = p + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 0));
  fs.renameSync(tmp, p);
}

function randomToken() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let t = '';
  const bytes = crypto.randomBytes(24);
  for (let i = 0; i < 24; i++) t += chars[bytes[i] % chars.length];
  return t;
}

function upsertLicense(patch) {
  const db = load();
  const key = patch.token || patch.external_id;
  let lic = null;
  if (patch.token && db.licenses[patch.token]) lic = db.licenses[patch.token];
  if (!lic && patch.external_id) {
    lic = Object.values(db.licenses).find((l) => l.external_id === patch.external_id) || null;
  }
  if (!lic && patch.stripe_customer) {
    lic = Object.values(db.licenses).find((l) => l.stripe_customer === String(patch.stripe_customer) && l.status !== 'canceled') || null;
  }
  if (!lic) {
    lic = {
      token: patch.token || randomToken(),
      email: patch.email || '',
      source: patch.source || 'stripe',
      stripe_customer: patch.stripe_customer || null,
      stripe_subscription: patch.stripe_subscription || null,
      plan: patch.plan || 'pro',
      status: patch.status || 'active',
      expires_at: patch.expires_at == null ? null : patch.expires_at,
      created_at: Date.now(),
      external_id: patch.external_id || null,
    };
  } else {
    Object.assign(lic, {
      email: patch.email != null ? patch.email : lic.email,
      stripe_customer: patch.stripe_customer != null ? patch.stripe_customer : lic.stripe_customer,
      stripe_subscription: patch.stripe_subscription != null ? patch.stripe_subscription : lic.stripe_subscription,
      plan: patch.plan != null ? patch.plan : lic.plan,
      status: patch.status != null ? patch.status : lic.status,
      expires_at: patch.expires_at !== undefined ? patch.expires_at : lic.expires_at,
      external_id: patch.external_id != null ? patch.external_id : lic.external_id,
    });
  }
  db.licenses[lic.token] = lic;
  save(db);
  return lic;
}

function getByToken(token) {
  if (!token) return null;
  const lic = load().licenses[token];
  if (!lic) return null;
  if (lic.expires_at && lic.expires_at < Date.now() && lic.status !== 'lifetime') return null;
  if (lic.status === 'canceled') return null;
  const ok = ['active', 'trialing', 'past_due', 'lifetime'].includes(lic.status);
  return ok ? lic : null;
}

function eventSeen(id) {
  return Boolean(load().events[id]);
}

function markEvent(id) {
  const db = load();
  db.events[id] = Date.now();
  save(db);
}

module.exports = { upsertLicense, getByToken, eventSeen, markEvent, randomToken, dataDir };
