const {  Router  } = require('express');
const {  parseCookies, setCookie, clearCookie  } = require('./cookies');
const {  mailConfigured, sendMail, passwordResetEmail  } = require('./mail');
const {  createUsersApi, throttled, validSignup, verifyPassword  } = require('./users');
/**
 * @param {object} opts
 * @param {string} opts.appId
 * @param {string} opts.cookieName
 * @param {string} opts.siteName
 * @param {string} [opts.siteUrl]
 * @param {(token: string) => object|null|Promise<object|null>} [opts.claimLicenseLookup] legacy device token → license
 */
function createAuthRouter(opts) {
  const {
    appId,
    cookieName = `${appId}_s`,
    siteName = appId,
    siteUrl = process.env.SITE_URL || '',
    claimLicenseLookup = null,
  } = opts;

  const users = createUsersApi(appId);
  const router = Router();

  function secure(req) {
    return req.secure || req.headers['x-forwarded-proto'] === 'https';
  }

  function sessionUser(req) {
    const cookies = parseCookies(req);
    return users.userFromSessionToken(cookies[cookieName]);
  }

  function attachSession(res, req, token, maxAge) {
    setCookie(res, cookieName, token, { maxAge, secure: secure(req), httpOnly: true });
  }

  router.get('/me', (req, res) => {
    const u = sessionUser(req);
    res.json({
      user: u,
      pro: Boolean(u?.pro),
      mail: mailConfigured(),
      billing: Boolean(process.env.STRIPE_SECRET_KEY),
    });
  });

  router.post('/signup', async (req, res) => {
    try {
      const body = req.body || {};
      const err = validSignup(body);
      if (err) return res.status(400).json({ error: err });
      if (throttled(`signup:${req.ip}`)) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
      const { user, recoveryCodes } = users.createUser(body);
      const sess = users.startSession(user.id);
      attachSession(res, req, sess.token, sess.maxAge);
      res.status(201).json({
        user,
        recoveryCodes,
        message: 'Save these recovery codes — each works once if you lose access to email.',
      });
    } catch (e) {
      res.status(e.status || 500).json({ error: e.message || 'Signup failed' });
    }
  });

  router.post('/login', (req, res) => {
    try {
      const email = String(req.body?.email || '').trim();
      const password = String(req.body?.password || '');
      if (throttled(`login:${req.ip}:${email.toLowerCase()}`)) {
        return res.status(429).json({ error: 'Too many attempts. Try again later.' });
      }
      const raw = users.userByEmail(email);
      if (!raw || !verifyPassword(password, raw.pass)) {
        return res.status(401).json({ error: 'Wrong email or password' });
      }
      if (raw.disabled) return res.status(403).json({ error: 'Account disabled' });
      const sess = users.startSession(raw.id);
      attachSession(res, req, sess.token, sess.maxAge);
      res.json({ user: users.publicUser(raw) });
    } catch (e) {
      res.status(500).json({ error: e.message || 'Login failed' });
    }
  });

  router.post('/logout', (req, res) => {
    const cookies = parseCookies(req);
    users.endSession(cookies[cookieName]);
    clearCookie(res, cookieName, { secure: secure(req) });
    res.json({ ok: true });
  });

  router.post('/forgot', async (req, res) => {
    try {
      const email = String(req.body?.email || '').trim();
      if (throttled(`forgot:${req.ip}`)) return res.status(429).json({ error: 'Too many attempts.' });
      const reset = users.createResetToken(email);
      // Always same response (no email enumeration)
      if (reset) {
        const mail = passwordResetEmail({
          siteName,
          siteUrl: siteUrl || `${req.protocol}://${req.get('host')}`,
          token: reset.token,
          email: reset.user.email,
        });
        await sendMail(mail);
      }
      res.json({
        ok: true,
        mailed: mailConfigured(),
        message: mailConfigured()
          ? 'If that email has an account, a reset link is on the way.'
          : 'If that email has an account, a reset link was logged on the server (Resend not configured). You can also use a recovery code.',
      });
    } catch (e) {
      res.status(e.status || 500).json({ error: e.message || 'Could not send reset' });
    }
  });

  router.post('/reset', (req, res) => {
    try {
      const token = String(req.body?.token || '');
      const password = String(req.body?.password || '');
      if (password.length < 8) return res.status(400).json({ error: 'Use a password of at least 8 characters.' });
      const user = users.consumeResetToken(token, password);
      const sess = users.startSession(user.id);
      attachSession(res, req, sess.token, sess.maxAge);
      res.json({ user, message: 'Password updated.' });
    } catch (e) {
      res.status(e.status || 500).json({ error: e.message || 'Reset failed' });
    }
  });

  router.post('/recover', (req, res) => {
    try {
      const email = String(req.body?.email || '').trim();
      const code = String(req.body?.code || '').trim();
      if (throttled(`recover:${req.ip}`)) return res.status(429).json({ error: 'Too many attempts.' });
      const { user, session } = users.recoverWithCode(email, code);
      attachSession(res, req, session.token, session.maxAge);
      res.json({ user, message: 'Signed in with recovery code. That code cannot be reused.' });
    } catch (e) {
      res.status(e.status || 500).json({ error: e.message || 'Recovery failed' });
    }
  });

  router.post('/claim', async (req, res) => {
    try {
      const u = sessionUser(req);
      if (!u) return res.status(401).json({ error: 'Log in first' });
      const token = String(req.body?.token || '').trim();
      if (!token) return res.status(400).json({ error: 'Paste your old device license token' });
      if (!claimLicenseLookup) return res.status(501).json({ error: 'Claim not available on this app' });
      const lic = await claimLicenseLookup(token);
      const updated = users.claimLicense(u.id, lic);
      res.json({ user: updated, message: 'License linked to your account.' });
    } catch (e) {
      res.status(e.status || 500).json({ error: e.message || 'Claim failed' });
    }
  });

  return {
    router,
    users,
    cookieName,
    sessionUser,
    requireUser(req, res) {
      const u = sessionUser(req);
      if (!u) {
        res.status(401).json({ error: 'Sign in required' });
        return null;
      }
      return u;
    },
  };
}

module.exports = { createAuthRouter };
