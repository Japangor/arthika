/**
 * JSON-file user store: accounts, sessions, reset tokens, recovery codes.
 * Passwords: scrypt. Session cookie value is random; only SHA-256 is stored.
 */
const fs = require('fs');
const path = require('path');
const {  randomBytes, scryptSync, timingSafeEqual, createHash  } = require('crypto');
const SESSION_DAYS = 30;
const RESET_MS = 30 * 60 * 1000;

function dataDir() {
  const d = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function dbPath(appId) {
  return path.join(dataDir(), `auth-${appId || 'app'}.json`);
}

function load(appId) {
  const p = dbPath(appId);
  if (!fs.existsSync(p)) return { users: {}, sessions: {}, resets: {}, events: {} };
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return { users: {}, sessions: {}, resets: {}, events: {} };
  }
}

function save(appId, db) {
  const p = dbPath(appId);
  const tmp = `${p}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, p);
}

function newId(prefix = 'u_') {
  return prefix + randomBytes(9).toString('base64url');
}

function hashToken(t) {
  return createHash('sha256').update(String(t)).digest('hex');
}

function hashPassword(pw) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(String(pw), salt, 32).toString('hex')}`;
}

function verifyPassword(pw, stored) {
  const [salt, h] = String(stored || '').split(':');
  if (!salt || !h) return false;
  const a = scryptSync(String(pw), salt, 32);
  const b = Buffer.from(h, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

function validSignup({ email, name, password }) {
  if (!/^[^@\s]{1,64}@[^@\s]{1,190}\.[a-z]{2,}$/i.test(email || '')) return 'Enter a valid email address.';
  if (!name || String(name).trim().length < 2) return 'Enter your name.';
  if (!password || String(password).length < 8) return 'Use a password of at least 8 characters.';
  return '';
}

function makeRecoveryCodes() {
  const codes = [];
  for (let i = 0; i < 8; i++) {
    codes.push(randomBytes(4).toString('hex').toUpperCase());
  }
  return codes;
}

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    plan: u.plan || 'free',
    status: u.status || 'active',
    pro: isPro(u),
    stripe_customer: u.stripe_customer || null,
    created_at: u.created_at,
  };
}

function isPro(u) {
  if (!u) return false;
  if (u.plan !== 'pro' && u.plan !== 'lifetime') return false;
  if (u.status === 'canceled' || u.status === 'disabled') return false;
  if (u.expires_at && u.expires_at < Date.now() && u.status !== 'lifetime') return false;
  return ['active', 'trialing', 'past_due', 'lifetime'].includes(u.status || 'active');
}

function createUsersApi(appId = 'app') {
  const id = appId;

  function createUser({ email, name, password, plan = 'free' }) {
    const db = load(id);
    const em = String(email).trim().toLowerCase();
    if (Object.values(db.users).some((u) => u.email === em)) {
      throw Object.assign(new Error('An account with that email already exists.'), { status: 409 });
    }
    const codes = makeRecoveryCodes();
    const user = {
      id: newId('u_'),
      email: em,
      name: String(name).trim().slice(0, 80),
      pass: hashPassword(password),
      plan: plan === 'pro' || plan === 'lifetime' ? plan : 'free',
      status: plan === 'lifetime' ? 'lifetime' : 'active',
      expires_at: null,
      stripe_customer: null,
      stripe_subscription: null,
      recovery_hashes: codes.map((c) => hashToken(c.toUpperCase())),
      created_at: new Date().toISOString(),
      disabled: false,
    };
    db.users[user.id] = user;
    save(id, db);
    return { user: publicUser(user), recoveryCodes: codes };
  }

  function userByEmail(email) {
    const em = String(email || '')
      .trim()
      .toLowerCase();
    return Object.values(load(id).users).find((u) => u.email === em) || null;
  }

  function userById(uid) {
    return load(id).users[uid] || null;
  }

  function updateUser(uid, patch) {
    const db = load(id);
    const u = db.users[uid];
    if (!u) return null;
    Object.assign(u, patch);
    db.users[uid] = u;
    save(id, db);
    return publicUser(u);
  }

  function changePassword(uid, pw) {
    const db = load(id);
    const u = db.users[uid];
    if (!u) return;
    u.pass = hashPassword(pw);
    for (const [k, s] of Object.entries(db.sessions)) {
      if (s.user_id === uid) delete db.sessions[k];
    }
    save(id, db);
  }

  function startSession(userId) {
    const db = load(id);
    const token = randomBytes(32).toString('base64url');
    const exp = Date.now() + SESSION_DAYS * 864e5;
    db.sessions[hashToken(token)] = { user_id: userId, expires: exp };
    save(id, db);
    return { token, maxAge: SESSION_DAYS * 86400 };
  }

  function endSession(token) {
    if (!token) return;
    const db = load(id);
    delete db.sessions[hashToken(token)];
    save(id, db);
  }

  function userFromSessionToken(token) {
    if (!token) return null;
    const db = load(id);
    const s = db.sessions[hashToken(token)];
    if (!s || s.expires < Date.now()) return null;
    const u = db.users[s.user_id];
    if (!u || u.disabled) return null;
    return publicUser(u);
  }

  function createResetToken(email) {
    const u = userByEmail(email);
    if (!u) return null; // don't reveal
    const db = load(id);
    const token = randomBytes(24).toString('base64url');
    db.resets[hashToken(token)] = { user_id: u.id, expires: Date.now() + RESET_MS };
    save(id, db);
    return { token, user: publicUser(u) };
  }

  function consumeResetToken(token, newPassword) {
    const db = load(id);
    const r = db.resets[hashToken(token)];
    if (!r || r.expires < Date.now()) throw Object.assign(new Error('Reset link expired. Request a new one.'), { status: 400 });
    const u = db.users[r.user_id];
    if (!u) throw Object.assign(new Error('Account not found'), { status: 404 });
    u.pass = hashPassword(newPassword);
    delete db.resets[hashToken(token)];
    for (const [k, s] of Object.entries(db.sessions)) {
      if (s.user_id === u.id) delete db.sessions[k];
    }
    save(id, db);
    return publicUser(u);
  }

  function recoverWithCode(email, code) {
    const u = userByEmail(email);
    if (!u) throw Object.assign(new Error('Invalid email or recovery code'), { status: 400 });
    const h = hashToken(String(code).trim().toUpperCase());
    const db = load(id);
    const user = db.users[u.id];
    const idx = (user.recovery_hashes || []).indexOf(h);
    if (idx < 0) throw Object.assign(new Error('Invalid email or recovery code'), { status: 400 });
    user.recovery_hashes.splice(idx, 1); // one-time
    save(id, db);
    const sess = startSession(user.id);
    return { user: publicUser(user), session: sess };
  }

  /** Attach legacy device license to this user (one-time). */
  function claimLicense(userId, license) {
    if (!license) throw Object.assign(new Error('No license found for that token'), { status: 404 });
    const db = load(id);
    const u = db.users[userId];
    if (!u) throw Object.assign(new Error('Account not found'), { status: 404 });
    // Prevent double-claim of same external id
    const ext = license.external_id || license.token;
    const taken = Object.values(db.users).find(
      (x) => x.id !== userId && x.claimed_license === ext
    );
    if (taken) throw Object.assign(new Error('That license is already linked to another account'), { status: 409 });
    u.plan = license.plan === 'lifetime' || license.status === 'lifetime' ? 'lifetime' : 'pro';
    u.status = license.status === 'lifetime' ? 'lifetime' : license.status || 'active';
    u.expires_at = license.expires_at || null;
    u.stripe_customer = license.stripe_customer || u.stripe_customer;
    u.stripe_subscription = license.stripe_subscription || u.stripe_subscription;
    u.claimed_license = ext;
    db.users[userId] = u;
    save(id, db);
    return publicUser(u);
  }

  function grantPro(userId, { status = 'active', expires_at = null, stripe_customer, stripe_subscription, lifetime = false } = {}) {
    return updateUser(userId, {
      plan: lifetime ? 'lifetime' : 'pro',
      status: lifetime ? 'lifetime' : status,
      expires_at: lifetime ? null : expires_at,
      ...(stripe_customer != null ? { stripe_customer } : {}),
      ...(stripe_subscription != null ? { stripe_subscription } : {}),
    });
  }

  function revokePro(userId) {
    return updateUser(userId, { plan: 'free', status: 'canceled', stripe_subscription: null });
  }

  function userByStripeCustomer(customerId) {
    if (!customerId) return null;
    return Object.values(load(id).users).find((u) => u.stripe_customer === String(customerId)) || null;
  }

  return {
    createUser,
    userByEmail,
    userById,
    updateUser,
    changePassword,
    startSession,
    endSession,
    userFromSessionToken,
    createResetToken,
    consumeResetToken,
    recoverWithCode,
    claimLicense,
    grantPro,
    revokePro,
    userByStripeCustomer,
    publicUser,
    isPro,
    verifyPassword,
    validSignup,
  };
}

// login throttle
const tries = new Map();
function throttled(key, limit = 12, windowMs = 15 * 60e3) {
  const now = Date.now();
  const t = (tries.get(key) || []).filter((x) => now - x < windowMs);
  t.push(now);
  tries.set(key, t);
  return t.length > limit;
}

module.exports = { newId, hashPassword, verifyPassword, validSignup, isPro, createUsersApi, throttled };
