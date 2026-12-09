/** Minimal account + auth UI (server-rendered HTML). */

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * @param {object} opts
 * @param {string} opts.siteName
 * @param {string} opts.brandHtml  e.g. Cycle<span>24</span>
 * @param {string} [opts.themeColor]
 * @param {string} [opts.cssHref]
 * @param {string} [opts.homeHref]
 * @param {string} [opts.pricingHref]
 * @param {string} [opts.appHref]
 */
function renderAccountPage(opts = {}) {
  const {
    siteName = 'App',
    brandHtml = esc(siteName),
    themeColor = '#111',
    cssHref = '',
    homeHref = '/',
    pricingHref = '/pricing/',
    appHref = '/app/',
    assetV = '1',
  } = opts;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Account · ${esc(siteName)}</title>
  <meta name="robots" content="noindex">
  <meta name="theme-color" content="${esc(themeColor)}">
  ${cssHref ? `<link rel="stylesheet" href="${esc(cssHref)}?v=${esc(assetV)}">` : ''}
  <style>
    :root { --ink:#1a1216; --muted:#6b5560; --line:rgba(0,0,0,.1); --bg:#f7f2f5; --card:#fff; --accent:#e23d65; }
    *{box-sizing:border-box} body{margin:0;font:500 15px/1.45 system-ui,sans-serif;background:var(--bg);color:var(--ink)}
    .wrap{max-width:440px;margin:0 auto;padding:28px 18px 64px}
    header{display:flex;justify-content:space-between;align-items:center;margin-bottom:22px}
    header a{color:inherit;text-decoration:none;font-weight:800}
    .card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;margin-bottom:14px}
    h1{font-size:1.45rem;margin:0 0 8px} h2{font-size:1.05rem;margin:0 0 12px}
    label{display:block;font-size:.82rem;font-weight:700;margin:10px 0 4px}
    input{width:100%;padding:11px 12px;border-radius:10px;border:1px solid var(--line);font:inherit}
    .btn{display:inline-flex;justify-content:center;align-items:center;width:100%;margin-top:12px;padding:12px;border:0;border-radius:999px;background:var(--ink);color:#fff;font:800 .9rem system-ui;cursor:pointer;text-decoration:none}
    .btn.ghost{background:transparent;color:var(--ink);border:1px solid var(--line)}
    .btn.accent{background:var(--accent)}
    .muted{color:var(--muted);font-size:.9rem}
    .banner{display:none;padding:10px 12px;border-radius:10px;background:#fff;border:1px solid var(--line);margin-bottom:12px}
    .banner.on{display:block}.banner.err{border-color:#b91d48;color:#b91d48}
    .tabs{display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap}
    .tabs button{border:1px solid var(--line);background:#fff;border-radius:999px;padding:8px 12px;font:700 .8rem system-ui;cursor:pointer}
    .tabs button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
    .codes{font-family:ui-monospace,monospace;font-size:.85rem;background:#f3eef1;padding:12px;border-radius:10px;white-space:pre-wrap}
    [hidden]{display:none!important}
    .row{display:flex;gap:8px;flex-wrap:wrap}.row .btn{width:auto;flex:1}
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <a href="${esc(homeHref)}">${brandHtml}</a>
      <nav class="muted"><a href="${esc(pricingHref)}">Pricing</a> · <a href="${esc(appHref)}">App</a></nav>
    </header>
    <div class="banner" id="msg"></div>

    <section class="card" id="panel-user" hidden>
      <h1>Your account</h1>
      <p class="muted" id="user-line"></p>
      <p id="plan-line"></p>
      <div class="row">
        <a class="btn accent" href="${esc(pricingHref)}" id="btn-upgrade">Get Pro</a>
        <button type="button" class="btn ghost" id="btn-portal" hidden>Manage billing</button>
        <button type="button" class="btn ghost" id="btn-logout">Log out</button>
      </div>
      <div id="claim-box" style="margin-top:18px">
        <h2>Claim old device license</h2>
        <p class="muted">Already paid Pro before accounts? Paste the device token from local storage.</p>
        <label for="claim-token">Device token</label>
        <input id="claim-token" autocomplete="off" placeholder="Paste token">
        <button type="button" class="btn" id="btn-claim">Link to this account</button>
      </div>
    </section>

    <section class="card" id="panel-auth">
      <h1>Sign in to ${esc(siteName)}</h1>
      <p class="muted">Pro follows your account — not just this browser. Passwords stay on our server; Stripe handles payments.</p>
      <div class="tabs" role="tablist">
        <button type="button" class="on" data-tab="login">Log in</button>
        <button type="button" data-tab="signup">Create account</button>
        <button type="button" data-tab="forgot">Forgot</button>
        <button type="button" data-tab="recover">Recovery code</button>
      </div>

      <form id="form-login">
        <label for="login-email">Email</label>
        <input id="login-email" name="email" type="email" autocomplete="username" required>
        <label for="login-pass">Password</label>
        <input id="login-pass" name="password" type="password" autocomplete="current-password" required>
        <button class="btn" type="submit">Log in</button>
      </form>

      <form id="form-signup" hidden>
        <label for="su-name">Name</label>
        <input id="su-name" name="name" autocomplete="name" required minlength="2">
        <label for="su-email">Email</label>
        <input id="su-email" name="email" type="email" autocomplete="email" required>
        <label for="su-pass">Password (8+ characters)</label>
        <input id="su-pass" name="password" type="password" autocomplete="new-password" required minlength="8">
        <button class="btn accent" type="submit">Create account</button>
      </form>

      <form id="form-forgot" hidden>
        <label for="fg-email">Email</label>
        <input id="fg-email" name="email" type="email" required>
        <button class="btn" type="submit">Send reset link</button>
        <p class="muted">Uses Resend when configured. Otherwise check recovery codes.</p>
      </form>

      <form id="form-recover" hidden>
        <label for="rc-email">Email</label>
        <input id="rc-email" name="email" type="email" required>
        <label for="rc-code">Recovery code</label>
        <input id="rc-code" name="code" autocomplete="off" required>
        <button class="btn" type="submit">Sign in with code</button>
      </form>

      <form id="form-reset" hidden>
        <h2>Choose a new password</h2>
        <label for="rs-pass">New password</label>
        <input id="rs-pass" type="password" autocomplete="new-password" required minlength="8">
        <button class="btn accent" type="submit">Update password</button>
      </form>

      <div id="codes-box" hidden>
        <h2>Save your recovery codes</h2>
        <p class="muted">Each code works once. Store them offline — we cannot show them again.</p>
        <pre class="codes" id="codes"></pre>
        <button type="button" class="btn" id="codes-done">I saved them</button>
      </div>
    </section>
  </div>
  <script>
  (function () {
    var msg = document.getElementById('msg');
    function show(t, err) {
      msg.className = 'banner on' + (err ? ' err' : '');
      msg.textContent = t;
    }
    function tab(name) {
      document.querySelectorAll('.tabs button').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-tab') === name);
      });
      ['login','signup','forgot','recover'].forEach(function (n) {
        var f = document.getElementById('form-' + n);
        if (f) f.hidden = n !== name;
      });
      document.getElementById('form-reset').hidden = name !== 'reset';
      document.getElementById('codes-box').hidden = true;
    }
    document.querySelectorAll('.tabs button').forEach(function (b) {
      b.addEventListener('click', function () { tab(b.getAttribute('data-tab')); });
    });

    async function api(path, body) {
      var r = await fetch('/api/auth/' + path, {
        method: body ? 'POST' : 'GET',
        headers: body ? { 'content-type': 'application/json' } : {},
        credentials: 'same-origin',
        body: body ? JSON.stringify(body) : undefined,
      });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(j.error || 'Request failed');
      return j;
    }

    function paintUser(u) {
      document.getElementById('panel-auth').hidden = !!u;
      document.getElementById('panel-user').hidden = !u;
      if (!u) return;
      document.getElementById('user-line').textContent = u.name + ' · ' + u.email;
      document.getElementById('plan-line').textContent = u.pro
        ? 'Plan: Pro (' + (u.status || 'active') + ')'
        : 'Plan: Free';
      document.getElementById('btn-upgrade').textContent = u.pro ? 'Change plan' : 'Get Pro';
      document.getElementById('btn-portal').hidden = !u.pro;
      try {
        var old = localStorage.getItem('cycle24_pro_token') || localStorage.getItem('swaraj_pro_token') || localStorage.getItem('pro_token') || '';
        if (old) document.getElementById('claim-token').value = old;
      } catch (e) {}
    }

    api('me').then(function (j) { paintUser(j.user); }).catch(function () {});

    document.getElementById('form-login').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        var j = await api('login', { email: document.getElementById('login-email').value, password: document.getElementById('login-pass').value });
        paintUser(j.user);
        show('Welcome back.');
        var next = new URLSearchParams(location.search).get('next');
        if (next) location.href = next;
      } catch (err) { show(err.message, true); }
    });

    document.getElementById('form-signup').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        var j = await api('signup', {
          name: document.getElementById('su-name').value,
          email: document.getElementById('su-email').value,
          password: document.getElementById('su-pass').value,
        });
        document.getElementById('codes').textContent = (j.recoveryCodes || []).join('\\n');
        document.getElementById('form-signup').hidden = true;
        document.getElementById('codes-box').hidden = false;
        document.getElementById('codes-done').onclick = function () {
          paintUser(j.user);
          show('Account created. You can upgrade anytime.');
          var next = new URLSearchParams(location.search).get('next');
          if (next) location.href = next;
        };
      } catch (err) { show(err.message, true); }
    });

    document.getElementById('form-forgot').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        var j = await api('forgot', { email: document.getElementById('fg-email').value });
        show(j.message || 'Check your email.');
      } catch (err) { show(err.message, true); }
    });

    document.getElementById('form-recover').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        var j = await api('recover', { email: document.getElementById('rc-email').value, code: document.getElementById('rc-code').value });
        paintUser(j.user);
        show(j.message || 'Signed in.');
      } catch (err) { show(err.message, true); }
    });

    document.getElementById('form-reset').addEventListener('submit', async function (e) {
      e.preventDefault();
      var token = new URLSearchParams(location.search).get('reset') || '';
      try {
        var j = await api('reset', { token: token, password: document.getElementById('rs-pass').value });
        history.replaceState({}, '', '/account/');
        paintUser(j.user);
        show('Password updated.');
      } catch (err) { show(err.message, true); }
    });

    document.getElementById('btn-logout').addEventListener('click', async function () {
      await api('logout', {});
      paintUser(null);
      tab('login');
      show('Logged out.');
    });

    document.getElementById('btn-portal').addEventListener('click', async function () {
      try {
        var r = await fetch('/api/billing/portal', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', body: '{}' });
        var j = await r.json();
        if (!r.ok || !j.url) throw new Error(j.error || 'Portal failed');
        location.href = j.url;
      } catch (err) { show(err.message, true); }
    });

    document.getElementById('btn-claim').addEventListener('click', async function () {
      try {
        var j = await api('claim', { token: document.getElementById('claim-token').value.trim() });
        paintUser(j.user);
        show(j.message || 'License claimed.');
      } catch (err) { show(err.message, true); }
    });

    if (new URLSearchParams(location.search).get('reset')) {
      tab('reset');
      document.getElementById('form-reset').hidden = false;
      ['login','signup','forgot','recover'].forEach(function (n) {
        var f = document.getElementById('form-' + n); if (f) f.hidden = true;
      });
    }
  })();
  </script>
</body>
</html>`;
}

module.exports = { renderAccountPage };
