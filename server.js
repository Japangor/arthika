/**
 * Arthika — Stock Screener & AI Markets API + SEO web app.
 * Mirrors cricAi/server.js pattern (Express, Vercel serverless gate).
 */
const express = require('express');
const cors = require('cors');
const path = require('path');
const OpenAI = require('openai');
require('dotenv').config();

const { submitIndexNow } = require('./indexNow');
const stock = require('./stockData');
const { registerSEOPages, robotsTxt, buildSitemap } = require('./seoPages');
const { getNews } = require('./news');

const { registerNotifyRoutes } = require('./notify');
const { registerIapRoutes } = require('./iap');

const app = express();
const PORT = process.env.PORT || 3010;
const HOST = process.env.HOST || '0.0.0.0';
const IS_SERVERLESS = !!process.env.VERCEL;

const nvidiaClient = process.env.NVIDIA_API_KEY
  ? new OpenAI({
      apiKey: process.env.NVIDIA_API_KEY,
      baseURL: 'https://integrate.api.nvidia.com/v1',
    })
  : null;
const NVIDIA_MODEL = process.env.MODEL || 'openai/gpt-oss-20b';

app.use(cors());

// One indexable host: rail24 is canonical; gjam + www aliases 301 over.
app.use((req, res, next) => {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0].trim().split(':')[0].toLowerCase();
  if (!host) return next();
  const map = {
    'arthika.gjam.in': 'arthika.rail24.in',
    'www.arthika.gjam.in': 'arthika.rail24.in',
    'www.arthika.rail24.in': 'arthika.rail24.in',
    'arthika.in': 'arthika.rail24.in',
    'www.arthika.in': 'arthika.rail24.in',
  };
  const preferred = map[host];
  if (!preferred || preferred === host) return next();
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0].trim() || 'https';
  return res.redirect(301, `${proto}://${preferred}${req.originalUrl || '/'}`);
});

// Stripe webhooks need the raw body — mount before express.json().
const billing = require('./billing');
const { setAuth } = billing;
const { createAuth } = require('./auth');
const licenseStore = require('./billing/store');
billing.mountWebhook(app);


const auth = createAuth({
  appId: 'arthika',
  cookieName: process.env.COOKIE_NAME || 'arthika_s',
  siteName: 'Arthika',
  siteUrl: process.env.SITE_URL || 'https://arthika.in',
  claimLicenseLookup: (token) => {
    const lic = licenseStore.getByToken(token);
    if (!lic || (lic.plan !== 'pro' && lic.status !== 'lifetime' && lic.status !== 'active')) return null;
    return lic;
  },
});
setAuth(auth);

app.use(express.json());
app.use('/api/auth', auth.router);
app.get(['/account','/account/'], (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.type('html').send(auth.renderAccountPage({ siteName: 'Arthika', homeHref: '/', pricingHref: '/pricing/', appHref: '/' }));
});
app.use('/api/billing', billing.createRouter());
app.get(['/pricing', '/pricing/'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'pricing.html'));
});

function requestIsPro(req) {
  if (req.query.pro === '1' || req.query.pro === 'true') return true;
  const token =
    (req.headers.authorization && String(req.headers.authorization).replace(/^Bearer\s+/i, '')) ||
    req.headers['x-pro-token'] ||
    req.query.token;
  return billing.stripe.isProToken(token);
}

// SEO routes before static
registerSEOPages(app);

app.use(express.static(path.join(__dirname, 'public')));

// --- Health ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'arthika', ts: Date.now() });
});

// --- Finance / markets news (free RSS aggregation) ---
app.get('/api/news', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 40, 100);
    const tag = (req.query.tag || req.query.topic || '').toString().trim() || null;
    const data = await getNews(limit, tag);
    res.json({ status: 1, count: data.length, tag: tag || null, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

// --- IAP verification + cron-driven push notifications ---
registerIapRoutes(app);
registerNotifyRoutes(app);

// --- Market ---
app.get('/api/market/indices', async (_req, res) => {
  try {
    const data = await stock.getIndices();
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/market/movers', async (req, res) => {
  try {
    const type = req.query.type || 'gainers';
    const { gainers, losers } = await stock.getTopGainerLoser();
    const data = type === 'losers' ? losers : gainers;
    res.json({ status: 1, data: data.slice(0, 30), type });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/market/global', async (_req, res) => {
  try {
    const data = await stock.getGlobalMarket();
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/market/commodities', async (_req, res) => {
  try {
    const data = await stock.getCommodities();
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/market/heatmap', async (_req, res) => {
  try {
    const data = await stock.getHeatmap();
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

// --- Smart money ---
app.get('/api/smart-money/insider', async (_req, res) => {
  try {
    const data = await stock.getInsiderTrades();
    res.json({ status: 1, data: data.data, date: data.date });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/smart-money/slb', async (req, res) => {
  try {
    const data = await stock.getSlbData(req.query.date);
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/smart-money/slb-dates', async (_req, res) => {
  try {
    const data = await stock.getSlbDates();
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/smart-money/fii-dii', async (req, res) => {
  try {
    const data = await stock.getFiiDii(req.query.segment || 'index');
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

// --- Derivatives & calendars ---
app.get('/api/derivatives/ban-list', async (_req, res) => {
  try {
    const data = await stock.getBanList();
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/derivatives/lot-size', async (_req, res) => {
  try {
    const data = await stock.getFnoLotSize();
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/calendar/results', async (_req, res) => {
  try {
    const data = await stock.getResultsCalendar();
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/calendar/ipo', async (_req, res) => {
  try {
    const data = await stock.getIpoCalendar();
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

// --- Patterns & sector ---
app.get('/api/patterns/candlestick', async (req, res) => {
  try {
    const period = req.query.period === 'week' ? 'week' : 'day';
    const data = await stock.getCandlestickPatterns(period);
    res.json({ status: 1, data, period });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/sectors', async (_req, res) => {
  try {
    const data = await stock.getSectorAnalysis();
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

// --- Search ---
app.get('/api/search', async (req, res) => {
  try {
    const data = await stock.searchStocks(req.query.q || '', 25);
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

// --- Recommendations (free cap) ---
app.get('/api/recommend', async (req, res) => {
  try {
    const pro = requestIsPro(req);
    const raw = await stock.getRecommendations();
    const cap = pro ? 999 : 5;
    res.json({
      status: 1,
      data: {
        buy: (raw.buy || []).slice(0, cap),
        sell: (raw.sell || []).slice(0, cap),
      },
      pro,
    });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

// --- Screener ---
app.get('/api/stocks', async (req, res) => {
  try {
    const filter = req.query.filter || 'all';
    const limit = Math.min(parseInt(req.query.limit, 10) || 100, 500);
    const data = await stock.getScreenerList({
      filter,
      limit,
      cap: req.query.cap,
      sort: req.query.sort,
    });
    res.json({ status: 1, count: data.length, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

// --- Stock detail ---
app.get('/api/stock/:symbol', async (req, res) => {
  try {
    const data = await stock.getStockOverview(req.params.symbol);
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/stock/:symbol/financials', async (req, res) => {
  try {
    const s = req.params.symbol;
    const [pl, bs, cf] = await Promise.all([
      stock.getProfitLoss(s),
      stock.getBalanceSheet(s),
      stock.getCashFlow(s),
    ]);
    res.json({ status: 1, data: { profitLoss: pl, balanceSheet: bs, cashFlow: cf } });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/stock/:symbol/technicals', async (req, res) => {
  try {
    const s = req.params.symbol;
    const [indicators, ma] = await Promise.all([
      stock.getTechnicalIndicators(s).catch(() => ({})),
      stock.getMovingAverages(s).catch(() => ({})),
    ]);
    res.json({ status: 1, data: { indicators, movingAverages: ma } });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/stock/:symbol/returns', async (req, res) => {
  try {
    const data = await stock.getReturns(req.params.symbol);
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/stock/:symbol/shareholding', async (req, res) => {
  try {
    const data = await stock.getShareholdingPattern(req.params.symbol);
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/stock/:symbol/peers', async (req, res) => {
  try {
    const data = await stock.getPeers(req.params.symbol);
    res.json({ status: 1, data });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

app.get('/api/stock/:symbol/corp-actions', async (req, res) => {
  try {
    const [actions, filings] = await Promise.all([
      stock.getCorpActions(req.params.symbol),
      stock.getCorpAnnouncements(req.params.symbol),
    ]);
    res.json({ status: 1, data: { actions, filings } });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

// --- AI insight (NVIDIA NIM) ---
const aiCache = new Map();

app.get('/api/ai/insight/:symbol', async (req, res) => {
  const s = stock.sym(req.params.symbol);
  const pro = requestIsPro(req);
  const cacheKey = `${s}:${new Date().toISOString().slice(0, 10)}`;

  try {
  if (aiCache.has(cacheKey)) {
    const full = aiCache.get(cacheKey);
    return res.json({
      status: 1,
      data: {
        symbol: s,
        insight: pro ? full : full.slice(0, 420) + (full.length > 420 ? '…' : ''),
        truncated: !pro,
      },
    });
  }

  const overview = await stock.getStockOverview(s);
  const prompt = `You are a concise Indian equity analyst. Summarize ${overview.company_name} (${s}) for retail investors in 3 short paragraphs: valuation vs sector, key risks, and what to watch next quarter. Use the data: LTP ${overview.quote?.ltp}, change ${overview.quote?.change_percent}%, recommendation ${overview.recommendation}. Not investment advice.`;

  let insight = `**${overview.company_name} (${s})** — Trading at ₹${overview.quote?.ltp ?? '—'} (${overview.quote?.change_percent ?? 0}%). Signal: ${overview.recommendation}. Review fundamentals, debt, and sector trends before investing. This is not investment advice.`;

  if (nvidiaClient) {
    try {
      const completion = await nvidiaClient.chat.completions.create({
        model: NVIDIA_MODEL,
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 500,
        temperature: 0.4,
      });
      insight = completion.choices?.[0]?.message?.content?.trim() || insight;
    } catch (aiErr) {
      console.warn('[AI]', aiErr.message);
    }
  }

  aiCache.set(cacheKey, insight);

  res.json({
    status: 1,
    data: {
      symbol: s,
      insight: pro ? insight : insight.slice(0, 420) + (insight.length > 420 ? '…' : ''),
      truncated: !pro,
    },
  });
  } catch (e) {
    res.status(500).json({ status: 0, error: e.message });
  }
});

// --- SEO cron (cron-job.org): IndexNow + sitemap ping ---
function cronAuth(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return true;
  const auth = req.headers.authorization || '';
  const qKey = req.query.key || req.query.token;
  if (auth === `Bearer ${secret}` || qKey === secret) return true;
  res.status(401).json({ error: 'Unauthorized' });
  return false;
}

app.get('/api/cron/indexnow', async (req, res) => {
  if (!cronAuth(req, res)) return;
  try {
    const result = await submitIndexNow();
    res.json({ ok: true, ...result });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Unified SEO refresh: IndexNow + Bing ping + Google Indexing API (priority URLs)
app.get('/api/cron/seo-refresh', async (req, res) => {
  if (!cronAuth(req, res)) return;
  const includeGoogle = String(req.query.google ?? '1') !== '0';
  const steps = {};
  try {
    let extra = [];
    try {
      const stock = require('./stockData');
      const { gainers, losers } = await stock.getTopGainerLoser();
      extra = [...(gainers || []), ...(losers || [])]
        .slice(0, 25)
        .map((s) => `/stocks/${String(s.symbol || '').toLowerCase()}`);
    } catch (_) {}
    steps.indexnow = await submitIndexNow(extra);
    steps.indexnow.ok = true;
  } catch (e) {
    steps.indexnow = { ok: false, error: e.message };
  }
  if (includeGoogle) {
    try {
      const { submitGoogleIndexing } = require('./scripts/submit_google_indexing');
      steps.googleIndexing = await submitGoogleIndexing();
    } catch (e) {
      steps.googleIndexing = { ok: false, error: e.message };
    }
  } else {
    steps.googleIndexing = { ok: true, skipped: true };
  }
  try {
    const { buildSitemapUrlList } = require('./seoPages');
    const { paths } = await buildSitemapUrlList();
    steps.sitemap = { ok: true, urls: paths.length };
  } catch (e) {
    steps.sitemap = { ok: false, error: e.message };
  }
  const ok = Object.values(steps).every((s) => s.ok !== false);
  res.json({ ok, service: 'arthika', steps, ts: Date.now() });
});

// --- Sitemap & robots ---
app.get('/sitemap.xml', async (req, res) => {
  try {
    const xml = await buildSitemap();
    res.type('application/xml').send(xml);
  } catch (e) {
    res.status(500).send('<!-- sitemap error -->');
  }
});

app.get('/robots.txt', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.type('text/plain').send(robotsTxt(req));
});

// AdMob crawler — must be plain text (never SPA HTML).
app.get(['/app-ads.txt', '/ads.txt'], (req, res) => {
  res.type('text/plain').sendFile(path.join(__dirname, 'public', 'app-ads.txt'));
});

// Arthika Learn: the interactive 3D book (static page, own assets under /learn/)
app.get(['/learn', '/learn/'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'learn', 'index.html'));
});

// SPA fallback
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/')) return next();
  res.sendFile(path.join(__dirname, 'public', 'shell.html'));
});

if (!IS_SERVERLESS) {
  app.listen(PORT, HOST, () => {
    console.log(`Arthika running http://${HOST}:${PORT}`);
  });
}

module.exports = app;
