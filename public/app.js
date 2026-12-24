'use strict';

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */
const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const cache = new Map();

function proToken() {
  try { return localStorage.getItem('arthika_pro_token') || ''; } catch (e) { return ''; }
}
async function api(path) {
  if (cache.has(path)) return cache.get(path);
  const headers = {};
  const token = proToken();
  if (token) headers['X-Pro-Token'] = token;
  let url = path;
  if (token && (path.includes('/api/ai/insight') || path.includes('/api/recommend'))) {
    url += (path.includes('?') ? '&' : '?') + 'pro=1';
  }
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(r.status + ' ' + r.statusText);
  const j = await r.json();
  cache.set(path, j);
  return j;
}

function num(v) {
  if (v === null || v === undefined || v === '') return NaN;
  const x = Number(v);
  return Number.isFinite(x) ? x : NaN;
}
function fmt(v, dec = 2) {
  const x = num(v);
  if (Number.isNaN(x)) return '—';
  return x.toLocaleString('en-IN', { maximumFractionDigits: dec, minimumFractionDigits: 0 });
}
function money(v, dec = 2) {
  const x = num(v);
  return Number.isNaN(x) ? '—' : '₹' + fmt(x, dec);
}
function crore(v) {
  const x = num(v);
  if (Number.isNaN(x)) return '—';
  if (x >= 100000) return '₹' + fmt(x / 100000, 2) + ' L Cr';
  if (x >= 1000) return '₹' + fmt(x / 1000, 2) + ' K Cr';
  return '₹' + fmt(x, 2) + ' Cr';
}
function pctHTML(v) {
  const x = num(v);
  if (Number.isNaN(x)) return '<span class="muted">—</span>';
  const cls = x >= 0 ? 'up' : 'down';
  return `<span class="${cls} chip-pct">${x >= 0 ? '+' : ''}${fmt(x, 2)}%</span>`;
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
function dateShort(s) {
  if (!s) return '—';
  const str = String(s);
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str.slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
function spinner() { return '<div class="loading-screen"><span class="spinner"></span></div>'; }
function signCls(v) { return num(v) >= 0 ? 'up' : 'down'; }
function tri(v) { return `<span class="tri">${num(v) >= 0 ? '▲' : '▼'}</span>`; }
/* Red/green change pill: ▲ +1.2% or ▲ +261 */
function chgPill(v, { pct = true, dec = 2, prefix = '' } = {}) {
  const x = num(v);
  if (Number.isNaN(x)) return '';
  return `<span class="chg-pill ${signCls(x)}">${tri(x)}${x >= 0 ? '+' : '-'}${prefix}${fmt(Math.abs(x), dec)}${pct ? '%' : ''}</span>`;
}
/* Labelled mini progress bar. width: 0–100; cls: up | down | neutral */
function miniBar(label, width, cls, valueHTML) {
  const w = Math.max(0, Math.min(100, num(width) || 0));
  return `<div class="mb"><div class="k">${label}</div><div class="track"><span class="fill ${cls}" style="width:${w}%"></span></div><div class="v ${cls === 'neutral' ? '' : cls}">${valueHTML}</div></div>`;
}
/* Return % shown as a bar scaled against `scale` (abs % that fills the track). */
function returnBar(label, v, scale) {
  const x = num(v);
  if (Number.isNaN(x)) return miniBar(label, 0, 'neutral', '—');
  return miniBar(label, Math.max(4, (Math.abs(x) / scale) * 100), signCls(x), `${x >= 0 ? '+' : ''}${fmt(x, Math.abs(x) < 1 ? 2 : 1)}%`);
}
/* Today's candle (open / high / low / last) drawn from the quote itself — no history needed. */
function candleSVG(o, h, l, c) {
  [o, h, l, c] = [o, h, l, c].map(num);
  if ([o, h, l, c].some(Number.isNaN) || h <= l) return '';
  const H = 44, pad = 3, y = (v) => pad + ((h - v) / (h - l)) * (H - pad * 2);
  const top = Math.min(y(o), y(c)), bot = Math.max(y(o), y(c));
  const col = c >= o ? 'var(--green)' : 'var(--red)';
  return `<svg class="candle" width="22" height="${H}" viewBox="0 0 22 ${H}" role="img" aria-label="Today's range: open ${fmt(o)}, high ${fmt(h)}, low ${fmt(l)}, last ${fmt(c)}">
    <title>O ${fmt(o)} · H ${fmt(h)} · L ${fmt(l)} · Last ${fmt(c)}</title>
    <line x1="11" x2="11" y1="${y(h)}" y2="${y(l)}" stroke="${col}" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="5" y="${top}" width="12" height="${Math.max(2, bot - top)}" rx="2.5" fill="${col}"/>
  </svg>`;
}
function initials(sym, name) {
  const w = String(name || sym || '?').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const out = w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2);
  return esc(out.toUpperCase());
}
/* NSE cash session, Mon–Fri 09:15–15:30 IST. Exchange holidays aren't known here, so it can say "open" on one. */
function marketStatus() {
  const ist = new Date(Date.now() + (330 + new Date().getTimezoneOffset()) * 60000);
  const d = ist.getDay(), m = ist.getHours() * 60 + ist.getMinutes();
  const open = d >= 1 && d <= 5 && m >= 555 && m <= 930;
  return { open, date: ist.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) };
}
function heroHTML(title, sub, pill) {
  const h = document.getElementById('seo-intro') ? 'h2' : 'h1'; // the server already sent this page's h1
  return `<section class="hero">${pill || ''}<${h}>${title}</${h}>${sub ? `<p class="sub">${sub}</p>` : ''}</section>`;
}
/* AI text arrives as plain text with occasional **bold** markdown. */
function aiText(t) { return esc(t || 'Not available.').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'); }
const AI_DISCLAIMER = '<p class="ai-disclaimer">AI-generated and educational only — not investment advice. Arthika is not SEBI-registered. Do your own research before investing.</p>';
function adSlot(placement, opts) {
  opts = opts || {};
  const slot = opts.slot || '4698617583';
  const fmt = opts.format ? ` data-ad-format="${opts.format}"` : '';
  return `<div class="mkt-slot mkt-slot--inline" data-ad-slot="${slot}"${fmt} data-ad-placement="${placement}"></div>`;
}

/* ------------------------------------------------------------------ */
/* Router                                                            */
/* ------------------------------------------------------------------ */
function trackPage(path) {
  const title = document.title || 'Arthika';
  if (typeof gtag === 'function') {
    gtag('event', 'page_view', {
      page_path: path + (location.search || ''),
      page_title: title,
      page_location: location.origin + path + (location.search || ''),
    });
  }
}
/* The server sends each page with its own title, heading and text. Keep them until the visitor moves to another page. */
let serverPage = true;
function setPageTitle(title) {
  if (!serverPage) document.title = title;
}
function dropServerPage() {
  serverPage = false;
  document.getElementById('seo-intro')?.remove();
  document.getElementById('seo-content')?.remove();
}
function go(path) {
  history.pushState({}, '', path);
  dropServerPage();
  render();
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (a) { e.preventDefault(); go(a.getAttribute('href')); }
});
// Google's ad overlay fires popstate without changing the address: ignore those.
let shownPath = location.pathname;
window.addEventListener('popstate', () => {
  if (location.pathname === shownPath) return;
  dropServerPage();
  render();
});

function setActiveNav(path) {
  document.querySelectorAll('.topnav a, .drawer-nav a').forEach((a) => {
    const href = a.getAttribute('href');
    a.classList.toggle('active', href === path || (href !== '/' && path.startsWith(href)));
  });
}

async function render() {
  const path = location.pathname;
  shownPath = path;
  setActiveNav(path);
  if (path === '/screener' || path === '/stock-screener' || path === '/free-stock-screener' || path === '/nse-stock-screener' || path === '/indian-stock-screener' || path === '/online-stock-screener') setPageTitle('Stock Screener | Arthika');
  else if (path === '/ai-stock-screener' || path === '/ai-screener' || path === '/ai-stock-screening' || path === '/stock-screener-ai' || path === '/nse-ai-stock-screener') setPageTitle('AI Stock Screener | Arthika');
  else if (path === '/news' || path === '/market-news' || path === '/stock-news') setPageTitle('Market News | Arthika');
  else if (path === '/gainers' || path === '/top-gainers') setPageTitle('Top Gainers | Arthika');
  else if (path === '/losers' || path === '/top-losers') setPageTitle('Top Losers | Arthika');
  else if (path === '/' || path === '') setPageTitle('Arthika — AI Stock Screener & Free NSE Stock Screener | Live Markets');
  trackPage(path);
  const stock = path.match(/^\/stocks\/([a-z0-9&.-]+)/i);
  if (stock) { setPageTitle(`${stock[1].toUpperCase()} | Arthika`); return viewStock(stock[1].toUpperCase()); }
  const disc = path.match(/^\/discover\/([a-z]+)/i);
  if (disc) return viewFeed(disc[1]);
  if (path === '/screener' || path === '/stock-screener' || path === '/free-stock-screener' || path === '/nse-stock-screener' || path === '/indian-stock-screener' || path === '/online-stock-screener') return viewScreener('value');
  if (path === '/ai-stock-screener' || path === '/ai-screener' || path === '/ai-stock-screening' || path === '/stock-screener-ai' || path === '/nse-ai-stock-screener') return viewAiScreener();
  if (path === '/news' || path === '/market-news' || path === '/stock-news') return viewNews();
  if (path === '/global-markets' || path === '/world-markets' || path === '/global-stock-markets') return viewFeed('global');
  if (path === '/commodity-prices' || path === '/commodities' || path === '/gold-crude-prices') return viewFeed('commodities');
  if (path === '/intraday-trades' || path === '/intraday') return viewScreener('volume');
  if (path === '/discover') return viewDiscover();
  if (path === '/gainers' || path === '/top-gainers') return viewScreener('gainers');
  if (path === '/losers' || path === '/top-losers') return viewScreener('losers');
  if (path === '/ipo' || path === '/ipo-calendar') return viewFeed('ipo');
  if (path === '/results-calendar' || path === '/results') return viewFeed('results');
  if (path === '/fno-ban-list' || path === '/ban-list') return viewFeed('ban');
  if (path === '/stocks' || path === '/nse-stocks') return viewScreener('all');
  if (serverPage && path !== '/' && document.getElementById('seo-content')) {
    app.innerHTML = ''; // sector, index and theme lists are already in the page
    loadTicker();
    return;
  }
  return viewHome();
}

/* ------------------------------------------------------------------ */
/* Ticker (indices)                                                  */
/* ------------------------------------------------------------------ */
/* Market pulse strip: NSE indices, then world indices, commodities and FX. */
let tickerLoaded = false;
async function loadTicker() {
  const el = $('#ticker');
  if (!el || tickerLoaded) return;
  tickerLoaded = true;
  const settle = (p) => api(p).then((r) => r.data).catch(() => null);
  const [idx, glob, com] = await Promise.all([
    settle('/api/market/indices'), settle('/api/market/global'), settle('/api/market/commodities'),
  ]);
  const list = [].concat(
    idx || [],
    (glob || []).filter((g) => !/YIELD/i.test(g.symbol_name || '')),
    com?.commodities || [],
    (com?.currencies || []).filter((c) => /INR|DOLLAR/.test(c.symbol_name || '')),
  ).filter((i) => !Number.isNaN(num(i.change_percent)));
  if (!list.length) { tickerLoaded = false; el.innerHTML = ''; return; }
  el.innerHTML = list.map((i) => `
    <span class="ti"><b>${esc(i.symbol_name || 'Index')}</b>
      <span class="tv ${signCls(i.change_percent)}">${tri(i.change_percent)}${fmt(Math.abs(num(i.change_percent)))}%</span></span>`).join('');
}

/* ------------------------------------------------------------------ */
/* Home                                                              */
/* ------------------------------------------------------------------ */
function stockRow(s) {
  const sym = s.symbol || s.symbol_name || '';   // /api/recommend rows use symbol_name / last_trade_price
  return `<div class="stock-row" data-go="/stocks/${esc(sym.toLowerCase())}">
    <div class="l"><span class="avatar">${initials(sym, s.company_name)}</span>
      <div style="min-width:0"><div class="sym">${esc(sym)}</div><div class="co">${esc(s.company_name || '')}</div></div></div>
    <div class="r"><div class="mover-px">${money(s.ltp ?? s.last_trade_price ?? s.close)}</div>${pctHTML(s.change_percent)}</div>
  </div>`;
}
function bindGo(root) {
  root.querySelectorAll('[data-go]').forEach((r) =>
    r.addEventListener('click', () => go(r.dataset.go)));
}

async function viewHome() {
  const ms = marketStatus();
  app.innerHTML = `
    ${heroHTML('Markets Today', ms.date,
      `<div class="live-pill ${ms.open ? 'live' : 'closed'}">${ms.open ? 'Markets Live' : 'Markets Closed'}</div>`)}
    <div id="mkt-grid" class="mkt-grid">${spinner()}</div>
    <div class="sec-head"><div><h2>Top Movers</h2><p>Biggest NSE gainers and losers today</p></div></div>
    <div class="two-col">
      <div class="panel"><h2>Top Gainers <a class="more" data-go="/top-gainers">View all →</a></h2><div id="gainers" class="mover-list">${spinner()}</div></div>
      <div class="panel"><h2>Top Losers <a class="more" data-go="/top-losers">View all →</a></h2><div id="losers" class="mover-list">${spinner()}</div></div>
    </div>
    ${adSlot('home-mid')}
    <div id="heatmap"></div>
    <div class="sec-head"><div><h2>Explore</h2><p>Calendars, scans and smart-money trackers</p></div><a class="link-more" data-link href="/discover">All tools →</a></div>
    <div id="home-disc" class="disc-grid"></div>
  `;
  bindGo(app);
  loadTicker();
  loadMarketGrid();
  loadMovers('/api/market/movers?type=gainers', 'gainers', 8);
  loadMovers('/api/market/movers?type=losers', 'losers', 8);
  loadHeatmap();
  $('#home-disc').innerHTML = DISCOVER.slice(0, 4).map(discCard).join('');
  bindGo($('#home-disc'));
}

function rangeBar(low, cur, high) {
  const l = num(low), c = num(cur), h = num(high);
  if ([l, c, h].some(Number.isNaN) || h <= l) return '';
  const pos = Math.max(0, Math.min(100, ((c - l) / (h - l)) * 100));
  return `<div class="range-bar"><span class="range-fill" style="width:${pos}%"></span><span class="range-dot" style="left:${pos}%"></span></div>`;
}
function rangePos(low, cur, high) {
  const l = num(low), c = num(cur), h = num(high);
  if ([l, c, h].some(Number.isNaN) || h <= l) return NaN;
  return Math.max(0, Math.min(100, ((c - l) / (h - l)) * 100));
}

/* One overview card. Bars use only fields the feed provides:
   indices → 1D move, advances, declines; others → 1D move, day range, 52-week range. */
function marketCard(i, label, go) {
  const ltp = num(i.last_trade_price ?? i.close);
  const chg = num(i.change);
  const dec = Math.abs(ltp) < 1000 ? 2 : 0;
  let bars;
  const adv = num(i.advance), dcl = num(i.decline);
  if (!Number.isNaN(adv) && !Number.isNaN(dcl) && adv + dcl > 0) {
    const tot = adv + dcl;
    bars = returnBar('1D', i.change_percent, 3)
      + miniBar('Adv', (adv / tot) * 100, 'up', String(adv))
      + miniBar('Dec', (dcl / tot) * 100, 'down', String(dcl));
  } else {
    const day = rangePos(i.low, ltp, i.high);
    const y = num(i.high52) > 0 ? rangePos(i.low52, ltp, i.high52) : NaN;
    bars = returnBar('1D', i.change_percent, 3)
      + (Number.isNaN(day) ? '' : miniBar('Day', day, 'neutral', `${fmt(day, 0)}%`))
      + (Number.isNaN(y) ? '' : miniBar('52W', y, 'neutral', `${fmt(y, 0)}%`));
  }
  return `<div class="mkt-card"${go ? ` data-go="${go}"` : ''}>
    <div class="mc-top"><span class="mc-name" title="${esc(i.symbol_name)}">${esc(label || i.symbol_name)}</span>${chgPill(chg, { pct: false, dec: Math.abs(chg) < 100 ? 2 : 0 })}</div>
    <div class="mc-mid"><span class="mc-val">${fmt(ltp, dec)}</span>${candleSVG(i.open, i.high, i.low, ltp)}</div>
    <div class="mc-bars">${bars}</div>
  </div>`;
}

async function loadMarketGrid() {
  const el = $('#mkt-grid');
  const settle = (p) => api(p).then((r) => r.data).catch(() => null);
  const [idx, glob, com] = await Promise.all([
    settle('/api/market/indices'), settle('/api/market/global'), settle('/api/market/commodities'),
  ]);
  const find = (arr, re) => (arr || []).find((x) => re.test(x.symbol_name || ''));
  const cards = (idx || []).slice(0, 4).map((i) => marketCard(i));
  const extras = [
    [find(com?.commodities, /^GOLD$/i), 'Gold ($/oz)', '/commodity-prices'],
    [find(com?.commodities, /^CRUDE OIL$/i), 'Crude Oil ($)', '/commodity-prices'],
    [find(glob, /S&P 500/i), 'S&P 500 Fut', '/global-markets'],
    [find(com?.currencies, /^USD\/INR$/i), 'USD / INR', '/commodity-prices'],
  ];
  extras.forEach(([row, label, go]) => { if (row) cards.push(marketCard(row, label, go)); });
  el.innerHTML = cards.join('') || '<p class="empty">Market data is unavailable right now.</p>';
  bindGo(el);
}

function moverRow(s, maxAbs, rank) {
  const chg = num(s.change_percent) || 0;
  const cls = chg >= 0 ? 'up' : 'down';
  const w = maxAbs ? Math.max(6, Math.min(100, (Math.abs(chg) / maxAbs) * 100)) : 0;
  return `<div class="mover" data-go="/stocks/${esc((s.symbol || '').toLowerCase())}">
    <span class="rank">${rank}</span>
    <span class="avatar">${initials(s.symbol, s.company_name)}</span>
    <div class="mover-main">
      <div class="mover-sym">${esc(s.symbol)}</div>
      ${s.company_name ? `<div class="mover-co">${esc(s.company_name)}</div>` : ''}
      <div class="mover-bar"><span class="mover-fill ${cls}" style="width:${w}%"></span></div>
    </div>
    <div class="mover-r">
      <div class="mover-px">${money(s.ltp ?? s.close)}</div>
      <div class="${cls} mover-pct">${tri(chg)}${chg >= 0 ? '+' : ''}${fmt(chg)}%</div>
    </div>
  </div>`;
}

/* NIFTY 50 heatmap from /api/market/heatmap (daily / weekly / monthly change per stock). */
async function loadHeatmap() {
  const el = $('#heatmap');
  let map;
  try { map = (await api('/api/market/heatmap')).data || {}; } catch { return; }
  const syms = Object.keys(map);
  if (!syms.length) return;
  const periods = [['daily', '1D'], ['weekly', '1W'], ['monthly', '1M']];
  el.innerHTML = `<div class="sec-head"><div><h2>NIFTY 50 Heatmap</h2><p>Constituent moves, strongest first</p></div>
      <div class="seg" id="heat-seg">${periods.map(([k, l], i) => `<button data-p="${k}" class="${i ? '' : 'active'}">${l}</button>`).join('')}</div></div>
    <div class="heat-grid" id="heat-grid"></div>`;
  const draw = (p) => {
    const rows = syms.map((s) => ({ s, v: num(map[s][p]) })).filter((r) => !Number.isNaN(r.v)).sort((a, b) => b.v - a.v);
    const scale = p === 'daily' ? 3 : p === 'weekly' ? 6 : 12;
    $('#heat-grid').innerHTML = rows.map(({ s, v }) => {
      const a = Math.min(1, Math.abs(v) / scale);
      const col = v >= 0 ? 'var(--green)' : 'var(--red)';
      return `<div class="heat-tile" data-go="/stocks/${esc(s.toLowerCase())}" style="background:color-mix(in srgb, ${col} ${Math.round(10 + a * 55)}%, var(--surface))">
        <b>${esc(s)}</b><span>${v >= 0 ? '+' : ''}${fmt(v)}%</span></div>`;
    }).join('');
    bindGo($('#heat-grid'));
  };
  $('#heat-seg').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    $('#heat-seg .active')?.classList.remove('active');
    b.classList.add('active');
    draw(b.dataset.p);
  }));
  draw('daily');
}

async function loadMovers(path, id, cap) {
  const el = $('#' + id);
  try {
    const { data } = await api(path);
    const list = (data || []).slice(0, cap);
    if (!list.length) { el.innerHTML = '<p class="empty">No data right now.</p>'; return; }
    const maxAbs = Math.max(...list.map((s) => Math.abs(num(s.change_percent) || 0)), 1);
    el.innerHTML = list.map((s, i) => moverRow(s, maxAbs, i + 1)).join('');
    bindGo(el);
  } catch { el.innerHTML = '<p class="empty">Unavailable.</p>'; }
}

async function loadList(path, id, cap) {
  const el = $('#' + id);
  try {
    const { data } = await api(path);
    const rows = (data || []).slice(0, cap).map(stockRow).join('');
    el.innerHTML = rows || '<p class="empty">No data right now.</p>';
    bindGo(el);
  } catch { el.innerHTML = '<p class="empty">Unavailable.</p>'; }
}
async function loadRecommend() {
  const el = $('#recommend');
  try {
    const { data } = await api('/api/recommend');
    const rows = (data?.buy || []).slice(0, 8).map(stockRow).join('');
    el.innerHTML = rows || '<p class="empty">No recommendations.</p>';
    bindGo(el);
  } catch { el.innerHTML = '<p class="empty">Unavailable.</p>'; }
}

async function viewAiScreener() {
  app.innerHTML = `${heroHTML('AI Stock Screener', 'Screen NSE stocks live, then open any share for an AI-written read on it.',
      '<div class="live-pill">✦ AI Insights</div>')}
  <div class="two-col">
    <div class="panel"><h2>AI Buy Signals</h2><div id="recommend" class="mover-list">${spinner()}</div></div>
    <div class="panel"><h2>Value stocks to screen <a class="more" data-link href="/stock-screener">Screener →</a></h2><div id="ai-value">${spinner()}</div></div>
  </div>
  ${AI_DISCLAIMER}
  ${adSlot('ai-screener-mid')}`;
  bindGo(app);
  loadTicker();
  loadRecommend();
  const el = $('#ai-value');
  try {
    const { data } = await api('/api/stocks?filter=value&limit=12');
    el.innerHTML = (data || []).map(stockRow).join('') || '<p class="empty">No data.</p>';
    bindGo(el);
  } catch { el.innerHTML = '<p class="empty">Unavailable.</p>'; }
}

const NEWS_TOPIC_CHIPS = [
  ['', 'All'],
  ['india', 'India'],
  ['nse', 'NSE'],
  ['ipo', 'IPO'],
  ['global', 'Global'],
  ['commodities', 'Commodities'],
  ['banking', 'Banking'],
  ['rbi', 'RBI'],
  ['mutual-funds', 'Mutual funds'],
  ['fii', 'FII / F&O'],
  ['forex', 'Rupee'],
  ['fintech', 'Fintech'],
];

async function viewNews(initialTag = '') {
  const topicsHtml = `<div class="news-topics" id="news-topics">${NEWS_TOPIC_CHIPS.map(([t, l]) =>
    `<a href="/news" data-tag="${esc(t)}" class="${t === initialTag ? 'active' : ''}">${l}</a>`
  ).join('')}</div>
  <p class="muted" style="margin:0 0 1rem;font-size:.85rem">SEO topic pages:
    <a href="/news/topic/indian-stock-market">India</a> ·
    <a href="/news/topic/ipo-earnings">IPO</a> ·
    <a href="/news/topic/global-markets">Global</a> ·
    <a href="/news/topic/commodities-gold-crude">Commodities</a> ·
    <a href="/news/topic/banking-finance">Banking</a> ·
    <a href="/news/topic/rbi-macro">RBI</a>
  </p>`;
  app.innerHTML = `${heroHTML('Markets News', 'Indian &amp; global finance headlines — NSE, IPO, commodities, Wall Street &amp; more.')}
    ${topicsHtml}
    ${adSlot('news-top')}
    <div id="news-list">${spinner()}</div>`;
  bindGo(app);
  loadTicker();
  const el = $('#news-list');
  const load = async (tag) => {
    el.innerHTML = spinner();
    try {
      const q = tag ? `&tag=${encodeURIComponent(tag)}` : '';
      const { data } = await api(`/api/news?limit=50${q}`);
      if (!data?.length) { el.innerHTML = '<p class="empty">No headlines for this topic right now.</p>'; return; }
      el.innerHTML = '<div class="news-feed">' + data.map((n) =>
        `<a class="news-item" href="${esc(n.link)}" target="_blank" rel="noopener">
          <div class="news-title">${esc(n.title)}</div>
          <div class="news-meta"><span class="news-src">${esc(n.source)}</span>${n.excerpt ? ' · ' + esc(n.excerpt.slice(0, 120)) : ''}</div>
        </a>`).join('') + '</div>';
    } catch { el.innerHTML = '<p class="empty">Could not load news.</p>'; }
  };
  $('#news-topics')?.addEventListener('click', (e) => {
    const a = e.target.closest('[data-tag]');
    if (!a) return;
    e.preventDefault();
    $('#news-topics').querySelectorAll('a').forEach((x) => x.classList.toggle('active', x === a));
    load(a.dataset.tag || '');
  });
  await load(initialTag);
}
/* ------------------------------------------------------------------ */
/* Screener                                                          */
/* ------------------------------------------------------------------ */
const FILTERS = [
  ['all', 'All'], ['gainers', 'Gainers'], ['losers', 'Losers'],
  ['value', 'Value (PE<20)'], ['dividend', 'High Dividend'],
  ['volume', 'High Volume'], ['largecap', 'Large Cap'],
];
let screenerSort = { key: 'change_percent', dir: -1 };

async function viewScreener(initial = 'all') {
  app.innerHTML = `
    ${heroHTML('Stock Screener', 'Filter the full NSE universe by momentum, value, dividend &amp; size.')}
    <div class="toolbar" id="filters">${FILTERS.map(([v, l]) =>
      `<span class="chip ${v === initial ? 'active' : ''}" data-f="${v}">${l}</span>`).join('')}</div>
    <input type="search" id="scr-search" class="field" placeholder="Filter loaded results…" aria-label="Filter loaded results">
    ${adSlot('screener-top')}
    <div id="scr-table">${spinner()}</div>
  `;
  loadTicker();
  let current = initial;
  let rows = [];

  const draw = () => {
    const q = ($('#scr-search').value || '').trim().toUpperCase();
    let list = rows;
    if (q) list = list.filter((s) => (s.symbol || '').includes(q) || (s.company_name || '').toUpperCase().includes(q));
    const { key, dir } = screenerSort;
    list = [...list].sort((a, b) => ((num(b[key]) || -Infinity) - (num(a[key]) || -Infinity)) * (dir === -1 ? 1 : -1));
    $('#scr-table').innerHTML = screenerTable(list.slice(0, 200));
    bindGo($('#scr-table'));
    $('#scr-table').querySelectorAll('th[data-k]').forEach((th) =>
      th.addEventListener('click', () => {
        const k = th.dataset.k;
        screenerSort = { key: k, dir: screenerSort.key === k ? -screenerSort.dir : -1 };
        draw();
      }));
  };

  const load = async (f) => {
    current = f;
    $('#scr-table').innerHTML = spinner();
    try {
      const { data } = await api(`/api/stocks?filter=${f}&limit=300`);
      rows = data || [];
      draw();
    } catch { $('#scr-table').innerHTML = '<p class="empty">Could not load screener.</p>'; }
  };

  $('#filters').querySelectorAll('.chip').forEach((c) =>
    c.addEventListener('click', () => {
      $('#filters .chip.active')?.classList.remove('active');
      c.classList.add('active');
      load(c.dataset.f);
    }));
  $('#scr-search').addEventListener('input', draw);
  load(initial);
}

function screenerTable(list) {
  if (!list.length) return '<p class="empty">No matching stocks.</p>';
  const cols = [
    ['company_name', 'Stock'], ['ltp', 'LTP'], ['change_percent', 'Chg%'],
    ['market_cap', 'Mkt Cap (Cr)'], ['pe', 'P/E'], ['dividend_yield', 'Div%'], ['volume', 'Volume'],
  ];
  return `<div class="table-wrap"><table class="data"><thead><tr>${
    cols.map(([k, l]) => `<th data-k="${k}" class="${screenerSort.key === k ? 'sorted' : ''}">${l}${screenerSort.key === k ? (screenerSort.dir === -1 ? ' ↓' : ' ↑') : ''}</th>`).join('')
  }</tr></thead><tbody>${
    list.map((s) => `<tr data-go="/stocks/${esc((s.symbol || '').toLowerCase())}">
      <td><strong>${esc(s.symbol)}</strong><div class="co">${esc(s.company_name || '')}</div></td>
      <td>${money(s.ltp)}</td>
      <td>${pctHTML(s.change_percent)}</td>
      <td>${fmt(s.market_cap, 0)}</td>
      <td>${fmt(s.pe)}</td>
      <td>${s.dividend_yield ? fmt(s.dividend_yield) + '%' : '—'}</td>
      <td>${fmt(s.volume, 0)}</td>
    </tr>`).join('')
  }</tbody></table></div>`;
}

/* ------------------------------------------------------------------ */
/* Discover                                                          */
/* ------------------------------------------------------------------ */
const DISCOVER = [
  { type: 'ipo', title: 'IPO Calendar', desc: 'Live, upcoming & listed IPOs', icon: '📅', color: 'var(--gold)' },
  { type: 'results', title: 'Results Calendar', desc: 'Upcoming earnings meetings', icon: '🗓️', color: 'var(--accent)' },
  { type: 'candlestick', title: 'Candlestick Scans', desc: 'Daily bullish/bearish patterns', icon: '📊', color: 'var(--green)' },
  { type: 'ban', title: 'F&O Ban List', desc: 'Securities in ban & entrants', icon: '🚫', color: 'var(--red)' },
  { type: 'insider', title: 'Insider Trades', desc: 'Promoter & insider activity', icon: '👁️', color: 'var(--gold)' },
  { type: 'lotsize', title: 'F&O Lot Sizes', desc: 'Derivatives lot sizes', icon: '📦', color: 'var(--accent)' },
  { type: 'global', title: 'Global Markets', desc: 'World indices & bonds', icon: '🌐', color: 'var(--green)' },
  { type: 'commodities', title: 'Commodities & FX', desc: 'Gold, crude, currencies', icon: '💎', color: 'var(--gold)' },
];
function discCard(d) {
  return `<div class="disc-card" data-go="/discover/${d.type}">
    <div class="ic" style="background:${d.color}22;color:${d.color}">${d.icon}</div>
    <h3>${d.title}</h3><p>${d.desc}</p></div>`;
}
function viewDiscover() {
  app.innerHTML = `${heroHTML('Discover', 'IPOs, results, ban list, insider trades, patterns &amp; global markets.')}
    <div class="disc-grid">${DISCOVER.map(discCard).join('')}</div>
    ${adSlot('discover-bottom')}`;
  bindGo(app);
  loadTicker();
}

/* ------------------------------------------------------------------ */
/* Feed                                                              */
/* ------------------------------------------------------------------ */
const FEED_API = {
  ipo: '/api/calendar/ipo', results: '/api/calendar/results',
  candlestick: '/api/patterns/candlestick', ban: '/api/derivatives/ban-list',
  insider: '/api/smart-money/insider', lotsize: '/api/derivatives/lot-size',
  global: '/api/market/global', commodities: '/api/market/commodities',
};
async function viewFeed(type) {
  const meta = DISCOVER.find((d) => d.type === type) || { title: 'Feed' };
  app.innerHTML = `<div class="crumbs"><a data-link href="/discover">Discover</a> › ${meta.title}</div>
    ${heroHTML(meta.title, meta.desc || '')}${adSlot('feed-top')}<div id="feed">${spinner()}</div>`;
  bindGo(app);
  loadTicker();
  const el = $('#feed');
  try {
    const res = await api(FEED_API[type]);
    let rows = res.data;
    if (type === 'ban') {
      const m = res.data || {};
      rows = (m.securities_ban_result || []).concat(
        (m.possible_entrants_result || []).map((r) => ({ ...r, _entrant: true })));
    } else if (type === 'commodities') {
      const m = res.data || {};
      rows = (m.commodities || []).concat(m.currencies || []);
    }
    if (!rows || !rows.length) { el.innerHTML = '<p class="empty">No data available right now.</p>'; return; }
    el.innerHTML = feedTable(type, rows);
    bindGo(el);
  } catch { el.innerHTML = '<p class="empty">Could not load this feed.</p>'; }
}

function feedTable(type, rows) {
  const wrap = (head, body) => `<div class="table-wrap"><table class="data"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  const T = (s) => esc(s ?? '—');
  switch (type) {
    case 'ipo':
      return wrap('<th>Company</th><th>Exchange</th><th>Status</th><th>Open</th><th>Close</th><th>Price</th>',
        rows.map((r) => `<tr><td><strong>${T(r.symbol)}</strong><div class="co">${T(r.company_name)}</div></td>
          <td>${T(r.exchange)}</td><td>${T(r.ipo_status)}</td><td>${dateShort(r.start_date)}</td>
          <td>${dateShort(r.end_date)}</td><td>${T(r.price_range)}</td></tr>`).join(''));
    case 'results':
      return wrap('<th>Company</th><th>Meeting</th><th>LTP</th><th>Chg%</th>',
        rows.map((r) => `<tr data-go="/stocks/${esc((r.symbol || '').toLowerCase())}"><td><strong>${T(r.symbol)}</strong><div class="co">${T(r.long_name)}</div></td>
          <td>${dateShort(r.meeting_date)}</td><td>${num(r.last_trade_price) ? money(r.last_trade_price) : '—'}</td><td>${pctHTML(r.change_percent)}</td></tr>`).join(''));
    case 'candlestick':
      return wrap('<th>Stock</th><th>Pattern</th><th>Sentiment</th><th>Date</th>',
        rows.map((r) => `<tr data-go="/stocks/${esc((r.symbol || '').toLowerCase())}"><td><strong>${T(r.symbol)}</strong></td>
          <td>${T(r.pattern)}</td><td><span class="tag ${String(r.sentiment).toLowerCase().includes('bull') ? 'green' : 'red'}">${T(r.sentiment)}</span></td>
          <td>${dateShort(r.date)}</td></tr>`).join(''));
    case 'ban':
      return wrap('<th>Symbol</th><th>Status</th><th>Limit Next Day</th><th>Ban %</th>',
        rows.map((r) => `<tr><td><strong>${T(r.symbol_name)}</strong></td>
          <td>${r._entrant ? '<span class="tag gold">Possible entrant</span>' : '<span class="tag red">In ban</span>'}</td>
          <td>${T(r.limitfornextday)}</td><td>${fmt(r.current_percent, 0)}%</td></tr>`).join(''));
    case 'insider':
      return wrap('<th>Company</th><th>Acquirer</th><th>Qty</th><th>Type</th><th>Date</th>',
        rows.map((r) => `<tr><td><strong>${T(r.symbol_name)}</strong><div class="co">${T(r.company_name)}</div></td>
          <td>${T(r.acquirer)}</td><td>${fmt(r.no_of_securities, 0)}</td>
          <td><span class="tag ${String(r.acquisition_disposal).toLowerCase().includes('buy') ? 'green' : 'red'}">${T(r.acquisition_disposal)}</span></td>
          <td>${T(r.date)}</td></tr>`).join(''));
    case 'lotsize':
      return wrap('<th>Underlying</th><th>Symbol</th><th>Lot (current)</th><th>LTP</th>',
        rows.map((r) => {
          let lot = '—';
          try { const md = JSON.parse(r.month_data || '{}'); lot = Object.values(md)[0] || '—'; } catch {}
          return `<tr data-go="/stocks/${esc((r.symbol || '').toLowerCase())}"><td>${T(r.underlying)}</td><td><strong>${T(r.symbol)}</strong></td>
            <td>${esc(lot)}</td><td>${money(r.last_trade_price)}</td></tr>`;
        }).join(''));
    case 'global':
    case 'commodities':
      return wrap('<th>Name</th><th>LTP</th><th>Chg%</th><th>52W H</th><th>52W L</th>',
        rows.map((r) => `<tr><td><strong>${T(r.symbol_name)}</strong><div class="co">${T(r.region || r.type || '')}</div></td>
          <td>${fmt(r.last_trade_price ?? r.close)}</td><td>${pctHTML(r.change_percent)}</td>
          <td>${fmt(r.high52)}</td><td>${fmt(r.low52)}</td></tr>`).join(''));
    default:
      return '<p class="empty">Unsupported feed.</p>';
  }
}

/* ------------------------------------------------------------------ */
/* Stock detail                                                      */
/* ------------------------------------------------------------------ */
const STOCK_TABS = ['Overview', 'Valuation', 'Technicals', 'Shareholding', 'Peers', 'Corp Actions', 'AI Insight', 'About'];

async function viewStock(symbol) {
  app.innerHTML = `<div class="crumbs"><a data-link href="/">Markets</a> › <a data-link href="/screener">Stocks</a> › ${esc(symbol)}</div>
    <div id="stk-head">${spinner()}</div>
    ${adSlot('stock-top')}
    <div class="tabs" id="stk-tabs"></div>
    <div id="stk-body"></div>`;
  bindGo(app);
  loadTicker();

  let overview;
  try {
    const res = await api(`/api/stock/${symbol}`);
    overview = res.data || {};
  } catch {
    $('#stk-head').innerHTML = '<p class="empty">Could not load stock.</p>';
    return;
  }
  const q = overview.quote || {};
  const rec = (overview.recommendation || 'hold').toLowerCase();
  const rng = (label, lo, hi) => {
    if (Number.isNaN(rangePos(lo, q.ltp, hi))) return '';
    return `<div class="rng"><div class="lbl"><span>${label} low <b>${money(lo)}</b></span><span>high <b>${money(hi)}</b></span></div>${rangeBar(lo, q.ltp, hi)}</div>`;
  };
  $('#stk-head').innerHTML = `<div class="stock-head">
    <div class="sh-row">
      <div class="sh-id">
        <span class="avatar lg">${initials(symbol, overview.company_name)}</span>
        <div style="min-width:0">
          <h2 class="nm">${esc(overview.company_name || symbol)}</h2>
          <div class="meta">NSE: ${esc(symbol)} · ${esc(q.cap_category || '—')} ${rec === 'hold' ? '' : `<span class="pill ${esc(rec)}" title="Educational only, not advice">AI model: ${esc(rec)}</span>`}</div>
        </div>
      </div>
      <div class="px-row">
        <div class="px">${money(q.ltp)}</div>
        <div>${chgPill(q.change_percent)} <span class="muted">${num(q.change) >= 0 ? '+' : '−'}${money(Math.abs(num(q.change)))} today</span></div>
      </div>
    </div>
    <div class="sh-range">${rng('Day', q.low, q.high)}${rng('52W', q.low52, q.high52)}</div>
  </div>`;

  const tabsEl = $('#stk-tabs');
  tabsEl.innerHTML = STOCK_TABS.map((t, i) => `<span class="tab ${i === 0 ? 'active' : ''}" data-t="${t}">${t}</span>`).join('');
  const body = $('#stk-body');
  const showTab = (t) => {
    tabsEl.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.dataset.t === t));
    body.innerHTML = spinner();
    renderStockTab(t, symbol, overview).then((html) => { body.innerHTML = html; bindGo(body); attachAITeaser(body, symbol); });
  };
  tabsEl.querySelectorAll('.tab').forEach((x) => x.addEventListener('click', () => showTab(x.dataset.t)));
  showTab('Overview');
}

function metric(k, v) { return `<div class="metric"><div class="k">${k}</div><div class="v">${v}</div></div>`; }

async function renderStockTab(tab, symbol, ov) {
  const q = ov.quote || {};
  try {
    switch (tab) {
      case 'Overview': {
        let ret = {};
        try { ret = (await api(`/api/stock/${symbol}/returns`)).data?.stock_return || {}; } catch {}
        return `
          <div class="metric-grid">
            ${metric('Open', money(q.open))}
            ${metric('High', money(q.high))}
            ${metric('Low', money(q.low))}
            ${metric('Prev Close', money(q.close))}
            ${metric('Volume', fmt(q.volume, 0))}
            ${metric('Market Cap', crore(q.market_cap))}
          </div>
          <div class="section-title">Returns</div>
          <div class="returns-card"><div class="returns-row">
            ${[['return_1d', '1D', 5], ['return_5d', '1W', 10], ['return_1m', '1M', 20], ['return_6m', '6M', 50], ['return_1y', '1Y', 100], ['return_5y', '5Y', 300]]
              .map(([k, l, sc]) => returnBar(l, ret[k], sc)).join('')}
          </div></div>
          <div class="section-title">AI Snapshot</div>
          <div id="ai-teaser" class="ai-box"><span class="spinner"></span></div>`;
      }
      case 'Valuation':
        return `<div class="metric-grid">
          ${metric('Market Cap', crore(q.market_cap))}
          ${metric('P/E Ratio', fmt(q.pe))}
          ${metric('Dividend Yield', q.dividend_yield ? fmt(q.dividend_yield) + '%' : '—')}
          ${metric('Cap Category', esc(q.cap_category || '—'))}
          ${metric('52W High', money(q.high52))}
          ${metric('52W Low', money(q.low52))}
        </div>
        <p class="empty" style="text-align:left;padding:1rem 0">Detailed P&amp;L, balance sheet and cash-flow statements are available in the Arthika app.</p>`;
      case 'Technicals': {
        const { data } = await api(`/api/stock/${symbol}/technicals`);
        return technicalsHTML(data || {});
      }
      case 'Shareholding': {
        const { data } = await api(`/api/stock/${symbol}/shareholding`);
        return shareholdingHTML(data || {});
      }
      case 'Peers': {
        const { data } = await api(`/api/stock/${symbol}/peers`);
        if (!data || !data.length) return '<p class="empty">No peers found.</p>';
        return screenerTable(data);
      }
      case 'Corp Actions': {
        const { data } = await api(`/api/stock/${symbol}/corp-actions`);
        return corpActionsHTML(data || {});
      }
      case 'AI Insight': {
        const { data } = await api(`/api/ai/insight/${symbol}`);
        const truncated = data?.truncated && !proToken();
        return `<div class="ai-box"><h3>✦ AI Insight</h3><p>${aiText(data?.insight)}</p>
          ${AI_DISCLAIMER}
          ${truncated ? `<div class="upgrade-box"><p>You're seeing a free teaser. Unlock the full AI read with Arthika Pro.</p>
            <a class="ai-cta" href="/pricing/">Upgrade to Pro — from ₹149/mo</a></div>`
            : `<a class="ai-cta" href="${PLAY_URL}" target="_blank" rel="noopener">Also on the Arthika Android app</a>`}
          }</div>`;
      }
      case 'About':
        return `<div class="panel"><h2>${esc(ov.company_name || symbol)}</h2>
          <p class="co">NSE: ${esc(symbol)} · Sector cap: ${esc(q.cap_category || '—')}</p>
          <div class="metric-grid" style="margin-top:1rem">
            ${metric('Market Cap', crore(q.market_cap))}
            ${metric('P/E', num(q.pe) > 0 ? fmt(q.pe) : '—')}
            ${metric('Div Yield', q.dividend_yield ? fmt(q.dividend_yield) + '%' : '—')}
          </div>
          <p class="empty" style="text-align:left;padding-top:1rem">Full company profile, leadership and filings are available in the Arthika app.</p></div>`;
      default:
        return '<p class="empty">—</p>';
    }
  } catch {
    return '<p class="empty">This data is unavailable right now.</p>';
  }
}

async function attachAITeaser(root, symbol) {
  const el = root.querySelector('#ai-teaser');
  if (!el) return;
  try {
    const { data } = await api(`/api/ai/insight/${symbol}`);
    const truncated = data?.truncated && !proToken();
    el.innerHTML = `<h3>✦ AI Read</h3><p>${aiText(data?.insight)}</p>${AI_DISCLAIMER}
      ${truncated ? `<div class="upgrade-box"><p>Full AI insight is a Pro feature.</p>
        <a class="ai-cta" href="/pricing/">Buy or upgrade Pro</a></div>` : ''}`;
  } catch { el.innerHTML = '<p class="muted">AI insight unavailable.</p>'; }
}

function technicalsHTML(d) {
  const ind = d.indicators || {};
  const sma = ind.SMA || {};
  const periods = ['5', '10', '20', '50', '100', '200'];
  const smaCards = periods.filter((p) => sma[p] != null).map((p) => metric('SMA ' + p, fmt(sma[p]))).join('');
  // pick scalar indicators
  const scalars = Object.entries(ind)
    .filter(([k, v]) => k !== 'SMA' && (typeof v === 'number' || (typeof v === 'object' && v)))
    .slice(0, 12)
    .map(([k, v]) => {
      let val = v;
      if (v && typeof v === 'object') val = Object.values(v)[0];
      return metric(k.replace(/_/g, ' '), fmt(val));
    }).join('');
  if (!smaCards && !scalars) return '<p class="empty">No technical data.</p>';
  return `${smaCards ? '<div class="section-title">Moving Averages</div><div class="metric-grid">' + smaCards + '</div>' : ''}
    ${scalars ? '<div class="section-title">Indicators</div><div class="metric-grid">' + scalars + '</div>' : ''}`;
}

function shareholdingHTML(d) {
  const cols = d.columns || [];
  const rows = d.rows || [];
  if (!cols.length || !rows.length) return '<p class="empty">Shareholding data unavailable.</p>';
  const recent = cols.slice(-6);
  const startIdx = cols.length - recent.length;
  return `<div class="table-wrap"><table class="data"><thead><tr><th>Category</th>${
    recent.map((c) => `<th>${esc(c)}</th>`).join('')
  }</tr></thead><tbody>${
    rows.map((r) => `<tr><td>${esc(r.category_name || r.category)}</td>${
      recent.map((_, i) => `<td>${fmt((r.data || [])[startIdx + i])}%</td>`).join('')
    }</tr>`).join('')
  }</tbody></table></div>`;
}

function corpActionsHTML(d) {
  const actions = d.actions || {};
  const filings = d.filings || [];
  let html = '';
  const groups = ['dividend', 'split', 'bonus'];
  const all = groups.flatMap((g) => Array.isArray(actions[g]) ? actions[g].map((x) => ({ ...x, _g: g })) : []);
  if (all.length) {
    html += '<div class="section-title">Dividends, Splits & Bonus</div><div class="table-wrap"><table class="data"><thead><tr><th>Type</th><th>Detail</th><th>Ex-Date</th><th>Amount</th></tr></thead><tbody>' +
      all.map((a) => `<tr><td><span class="tag gold">${esc(a._g)}</span></td><td>${esc(a.subject || a.dividend_type || '—')}</td>
        <td>${dateShort(a.ex_date)}</td><td>${a.amount ? money(a.amount) : '—'}</td></tr>`).join('') +
      '</tbody></table></div>';
  }
  const fil = Array.isArray(filings) ? filings : (filings.corp_announcements || []);
  if (fil.length) {
    html += '<div class="section-title">Recent Filings</div>' + fil.slice(0, 15).map((f) =>
      `<div class="stock-row"><div><div class="sym">${esc(f.type || f.subject || 'Filing')}</div>
        <div class="co">${esc((f.description || f.attachment_name || f.headline || '').slice(0, 120))}</div></div>
        <div class="co">${dateShort(f.date || f.created_at || f.broadcast_date)}</div></div>`).join('');
  }
  return html || '<p class="empty">No corporate actions found.</p>';
}

/* ------------------------------------------------------------------ */
/* Global search                                                     */
/* ------------------------------------------------------------------ */
const searchBox = $('#search');
const searchResults = $('#search-results');
let searchTimer;
searchBox?.addEventListener('input', () => {
  clearTimeout(searchTimer);
  const q = searchBox.value.trim();
  if (q.length < 2) { searchResults.classList.add('hidden'); return; }
  searchTimer = setTimeout(async () => {
    try {
      const { data } = await api('/api/search?q=' + encodeURIComponent(q));
      if (!data || !data.length) { searchResults.classList.add('hidden'); return; }
      searchResults.innerHTML = data.slice(0, 12).map((s) =>
        `<div class="sr-item" data-go="/stocks/${esc((s.symbol || '').toLowerCase())}">
          <span><strong>${esc(s.symbol)}</strong><div class="sr-co">${esc(s.company_name || '')}</div></span>
          <span>${money(s.ltp)}</span></div>`).join('');
      searchResults.classList.remove('hidden');
      searchResults.querySelectorAll('[data-go]').forEach((r) =>
        r.addEventListener('click', () => { searchResults.classList.add('hidden'); searchBox.value = ''; go(r.dataset.go); }));
    } catch { searchResults.classList.add('hidden'); }
  }, 300);
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-wrap')) searchResults.classList.add('hidden');
});

/* ------------------------------------------------------------------ */
/* In-page install banner (app marketing)                            */
/* ------------------------------------------------------------------ */
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.gjam.arthika';
function mountInstallBanner() {
  try {
    if (proToken() || document.documentElement.dataset.pro === '1') return;
    const snoozed = Number(localStorage.getItem('arthika.install.snooze') || 0);
    if (snoozed && Date.now() < snoozed) return;
  } catch {}
  if (document.querySelector('.install-banner')) return;
  const bar = document.createElement('div');
  bar.className = 'install-banner';
  bar.innerHTML =
    `<div class="ib-icon">✦</div>` +
    `<div class="ib-text"><strong>Go Pro — ad-free + full AI</strong>` +
    `<span>From ₹149/mo · or get the free Android app</span></div>` +
    `<a class="ib-cta" href="/pricing/">Upgrade</a>` +
    `<button class="ib-close" aria-label="Dismiss">&times;</button>`;
  document.body.appendChild(bar);
  bar.querySelector('.ib-close').addEventListener('click', () => {
    bar.remove();
    try {
      localStorage.setItem('arthika.install.snooze', String(Date.now() + 7 * 864e5));
    } catch {}
  });
}

/* ------------------------------------------------------------------ */
/* Theme toggle, drawer menu, search submit                          */
/* ------------------------------------------------------------------ */
function isDark() {
  const t = document.documentElement.getAttribute('data-theme');
  if (t) return t === 'dark';
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}
$('#theme-btn')?.addEventListener('click', () => {
  const next = isDark() ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('arthika.theme', next); } catch {}
});

const drawer = $('#drawer');
const scrim = $('#drawer-scrim');
function setDrawer(open) {
  if (!drawer) return;
  drawer.classList.toggle('open', open);
  drawer.setAttribute('aria-hidden', String(!open));
  scrim?.classList.toggle('hidden', !open);
  $('#menu-btn')?.setAttribute('aria-expanded', String(open));
  if (open) drawer.querySelector('a')?.focus();
}
$('#menu-btn')?.addEventListener('click', () => setDrawer(!drawer.classList.contains('open')));
$('#drawer-close')?.addEventListener('click', () => setDrawer(false));
scrim?.addEventListener('click', () => setDrawer(false));
drawer?.addEventListener('click', (e) => { if (e.target.closest('a')) setDrawer(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setDrawer(false); });

$('.search-wrap')?.addEventListener('submit', () => {
  searchResults.querySelector('[data-go]')?.click();
});

/* boot */
render();
mountInstallBanner();
