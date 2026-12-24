/**
 * SEO engine for arthika.rail24.in — keyword-targeted hubs + stock detail pages
 * with server-rendered live data, FAQ blocks and rich JSON-LD structured data.
 *
 * Goal: rank for high-intent queries like "live stock screener", "intraday
 * trades today", "top gainers NSE", "IPO calendar", "F&O ban list" — not the
 * brand name. Each hub renders real, link-rich content crawlers can index.
 */
const path = require('path');
const fs = require('fs');
const stock = require('./stockData');

const SITE_URL = (process.env.SITE_URL || 'https://arthika.rail24.in').replace(/\/$/, '');
const BRAND = 'Arthika';
const APP_ID = 'com.gjam.arthika';
const PLAY_URL = `https://play.google.com/store/apps/details?id=${APP_ID}`;

let INDEX_HTML = null;
function readIndex() {
  if (INDEX_HTML) return INDEX_HTML;
  INDEX_HTML = fs.readFileSync(path.join(__dirname, 'public', 'shell.html'), 'utf8');
  return INDEX_HTML;
}

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function num(v) {
  const x = Number(v);
  return Number.isFinite(x) ? x : NaN;
}
function fmt(v, dec = 2) {
  const x = num(v);
  if (Number.isNaN(x)) return '—';
  return x.toLocaleString('en-IN', { maximumFractionDigits: dec });
}

/* ---------------- structured data ---------------- */
function websiteLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: BRAND,
    alternateName: 'Arthika Markets',
    url: SITE_URL + '/',
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: SITE_URL + '/stocks/{search_term_string}' },
      'query-input': 'required name=search_term_string',
    },
  };
}
function orgLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: BRAND,
    url: SITE_URL + '/',
    description: 'Free AI stock screener for NSE India — live prices, screeners, global markets and AI insights.',
    parentOrganization: { '@type': 'Organization', name: 'GJAM Technologies', url: 'https://gjam.in/', founder: { '@type': 'Person', name: 'Japan Gor', url: 'https://gjam.in/founder', sameAs: ['https://x.com/japangor', 'https://github.com/japangor'] }, sameAs: ['https://www.linkedin.com/company/gjam', 'https://play.google.com/store/apps/dev?id=6356826102828277953'] },
    sameAs: [PLAY_URL, 'https://x.com/japangor', 'https://www.linkedin.com/company/gjam'],
  };
}
function webAppLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Arthika AI Stock Screener',
    alternateName: ['Arthika Stock Screener', 'NSE AI Screener'],
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    browserRequirements: 'Requires JavaScript',
    url: SITE_URL + '/ai-stock-screener',
    description:
      'Free AI-powered NSE stock screener with live prices, value/dividend/momentum filters and Llama-powered stock insights for Indian equities.',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
    featureList: [
      'AI stock screening',
      'Live NSE prices',
      'Top gainers and losers',
      'IPO and results calendar',
      'Global markets and commodities',
    ],
  };
}
function appLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'MobileApplication',
    name: 'Arthika: NSE Stock Screener',
    operatingSystem: 'Android',
    applicationCategory: 'FinanceApplication',
    url: SITE_URL + '/app',
    downloadUrl: PLAY_URL,
    installUrl: PLAY_URL,
    description:
      'Arthika is a free NSE stock screener with live share prices, top gainers & losers, technical indicators, IPO & results calendar and AI-powered insights for Indian stocks.',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
    author: { '@type': 'Organization', name: 'GJAM Technologies', url: 'https://gjam.in' },
  };
}
function breadcrumbLd(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: SITE_URL + it.path,
    })),
  };
}
function faqLd(faqs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}
function itemListLd(items, name) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    numberOfItems: items.length,
    itemListElement: items.slice(0, 25).map((s, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${SITE_URL}/stocks/${String(s.symbol || '').toLowerCase()}`,
      name: `${s.symbol} ${s.company_name || ''}`.trim(),
    })),
  };
}

/* ---------------- html fragments ---------------- */
function stockTableHtml(items, limit = 30) {
  const rows = (items || []).slice(0, limit).map((s) => {
    const sym = esc(String(s.symbol || '').toLowerCase());
    return `<tr>
      <td><a href="/stocks/${sym}">${esc(s.symbol)} — ${esc(s.company_name || '')}</a></td>
      <td>₹${fmt(s.ltp ?? s.close)}</td>
      <td>${fmt(s.change_percent)}%</td>
      <td>${fmt(s.market_cap, 0)}</td>
      <td>${fmt(s.pe)}</td>
      <td>${s.dividend_yield ? fmt(s.dividend_yield) + '%' : '—'}</td>
    </tr>`;
  }).join('');
  if (!rows) return '';
  return `<table><thead><tr><th>Stock</th><th>Price</th><th>Change %</th><th>Market Cap (₹ Cr)</th><th>P/E</th><th>Div Yield</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function faqHtml(faqs) {
  if (!faqs || !faqs.length) return '';
  return '<h2>Frequently asked questions</h2>' + faqs.map((f) =>
    `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('');
}
function globalTableHtml(items, limit = 40) {
  const rows = (items || []).slice(0, limit).map((r) => `<tr>
    <td><strong>${esc(r.symbol_name || r.name)}</strong> <span class="muted">${esc(r.region || '')}</span></td>
    <td>${fmt(r.last_trade_price ?? r.close)}</td>
    <td>${fmt(r.change_percent)}%</td>
    <td>${fmt(r.high52)}</td>
    <td>${fmt(r.low52)}</td>
  </tr>`).join('');
  if (!rows) return '';
  return `<table><thead><tr><th>Index / Market</th><th>LTP</th><th>Change %</th><th>52W High</th><th>52W Low</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function commoditiesTableHtml(data, limit = 30) {
  const list = []
    .concat((data?.commodities || []).map((c) => ({ ...c, kind: 'Commodity' })))
    .concat((data?.currencies || []).map((c) => ({ ...c, kind: 'FX' })));
  const rows = list.slice(0, limit).map((r) => `<tr>
    <td><strong>${esc(r.symbol_name || r.name)}</strong> <span class="muted">${esc(r.kind)}</span></td>
    <td>${fmt(r.last_trade_price ?? r.close)}</td>
    <td>${fmt(r.change_percent)}%</td>
  </tr>`).join('');
  if (!rows) return '';
  return `<table><thead><tr><th>Commodity / Currency</th><th>Price</th><th>Change %</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function newsListHtml(items, limit = 25) {
  const rows = (items || []).slice(0, limit).map((n) =>
    `<li><a href="${esc(n.link)}" rel="noopener noreferrer">${esc(n.title)}</a> <span class="muted">— ${esc(n.source)}</span></li>`).join('');
  if (!rows) return '';
  return `<ul class="news-list">${rows}</ul>`;
}
function recommendTableHtml(recs, limit = 20) {
  const rows = (recs || []).slice(0, limit).map((r) => {
    const sym = esc(String(r.symbol_name || r.symbol || '').toLowerCase());
    return `<tr>
      <td><a href="/stocks/${sym}">${esc(r.symbol_name || r.symbol)} — ${esc(r.company_name || '')}</a></td>
      <td>₹${fmt(r.ltp ?? r.last_trade_price)}</td>
      <td>${fmt(r.change_percent)}%</td>
    </tr>`;
  }).join('');
  if (!rows) return '';
  return `<table><thead><tr><th>Stock</th><th>Price</th><th>Change %</th></tr></thead><tbody>${rows}</tbody></table>`;
}
function relatedNav() {
  const themes = THEMES.slice(0, 8)
    .map((t) => `<li><a href="/${t.slug}">${esc(t.linkText)}</a></li>`).join('');
  const sectors = SECTORS.slice(0, 8)
    .map((s) => `<li><a href="/stocks/sector/${s.slug}">${esc(s.linkText)}</a></li>`).join('');
  const newsTopics = (() => {
    try {
      return require('./news').getNewsTopics().slice(0, 8)
        .map((t) => `<li><a href="/news/topic/${t.slug}">${esc(t.linkText)}</a></li>`).join('');
    } catch (_) { return ''; }
  })();
  return `<nav aria-label="Explore"><h2>Explore Arthika</h2><ul>
    <li><a href="/ai-stock-screener">AI Stock Screener</a></li>
    <li><a href="/stock-screener">Free Stock Screener — NSE</a></li>
    <li><a href="/pricing/">Arthika Pro — Plans &amp; Pricing</a></li>
    <li><a href="/app">Download the Arthika Android App</a></li>
    <li><a href="/news">Markets &amp; Stocks News</a></li>
    <li><a href="/intraday-trades">Intraday Trades Today</a></li>
    <li><a href="/top-gainers">Top Gainers Today</a></li>
    <li><a href="/top-losers">Top Losers Today</a></li>
    <li><a href="/global-markets">Global Markets Today</a></li>
    <li><a href="/commodity-prices">Commodity Prices &amp; FX</a></li>
    <li><a href="/ipo">IPO Calendar</a></li>
    <li><a href="/results-calendar">Results Calendar</a></li>
    <li><a href="/fno-ban-list">F&amp;O Ban List</a></li>
    <li><a href="/stocks">NSE Stock List</a></li>
    <li><a href="/discover">Discover — IPO, Insider, Patterns</a></li>
  </ul>
  ${newsTopics ? `<h2>Finance news topics</h2><ul>${newsTopics}<li><a href="/news">All market news →</a></li></ul>` : ''}
  <h2>Popular stock screens</h2><ul>${themes}</ul>
  <h2>Stocks by sector</h2><ul>${sectors}
    <li><a href="/sectors">All sectors &amp; indices →</a></li>
  </ul></nav>`;
}

/* ---------------- SEO injection ---------------- */
function injectSEO(html, { title, description, canonical, jsonLd, bodyHtml, noindex }) {
  const lds = (Array.isArray(jsonLd) ? jsonLd : [jsonLd]).filter(Boolean);
  let out = html
    .replace(/<title>[^<]*<\/title>/i, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description"[^>]*>/i, `<meta name="description" content="${esc(description)}">`);
  if (!/name="description"/.test(out)) {
    out = out.replace('</head>', `<meta name="description" content="${esc(description)}">\n</head>`);
  }
  const head =
    `<link rel="canonical" href="${esc(canonical)}">\n` +
    `<meta name="robots" content="${noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large,max-snippet:-1'}">\n` +
    `<meta property="og:type" content="website">\n` +
    `<meta property="og:site_name" content="${BRAND}">\n` +
    `<meta property="og:title" content="${esc(title)}">\n` +
    `<meta property="og:description" content="${esc(description)}">\n` +
    `<meta property="og:url" content="${esc(canonical)}">\n` +
    `<meta name="twitter:card" content="summary_large_image">\n` +
    `<meta name="twitter:title" content="${esc(title)}">\n` +
    `<meta name="twitter:description" content="${esc(description)}">\n` +
    lds.map((l) => `<script type="application/ld+json">${JSON.stringify(l)}</script>`).join('\n') +
    `\n</head>`;
  out = out.replace('</head>', head);
  // The heading and its answer sit above the first ad and the live view; the figures, FAQs and links follow below it.
  const intro = (bodyHtml.match(/^\s*<h1[\s\S]*?<\/h1>(?:\s*<p[\s\S]*?<\/p>)?/) || [''])[0];
  const rest = bodyHtml.slice(intro.length);
  return out
    .replace('<div class="mkt-slot mkt-slot--banner"', (m) => `<header id="seo-intro">${intro}</header>\n\n  ${m}`)
    .replace('</main>', () => `</main>\n  <article id="seo-content">${rest}${relatedNav()}</article>`);
}

/* ---------------- hubs ---------------- */
const HUBS = [
  {
    path: '/',
    canonical: '/',
    crumb: [{ name: 'Home', path: '/' }],
    title: 'AI Stock Screener & Live NSE Market Today — Free Stock Screener India | Arthika',
    desc: 'Free AI stock screener for NSE India — screen 2000+ stocks by P/E, dividend, volume and momentum. Live intraday trades, top gainers & losers, global markets, commodities and AI insights.',
    h1: 'AI Stock Screener & Live NSE Market Today',
    intro: 'Arthika is a free AI stock screener for Indian markets — screen the entire NSE universe in real time by price, valuation, volume and dividend yield. Track intraday trades, top gainers and losers, IPOs, quarterly results, global indices, commodity prices and AI-powered insights on every stock.',
    section: async () => {
      const { gainers, losers } = await stock.getTopGainerLoser();
      return `<h2>Top gainers right now</h2>${stockTableHtml(gainers, 10)}` +
        `<h2>Top losers right now</h2>${stockTableHtml(losers, 10)}`;
    },
    faq: [
      { q: 'What is an AI stock screener?', a: 'An AI stock screener combines live market filters (P/E, dividend yield, volume, market cap) with AI-generated insights on each stock, helping you shortlist NSE shares faster than a manual spreadsheet.' },
      { q: 'What is a live stock screener?', a: 'A live stock screener lets you filter NSE-listed stocks in real time by metrics like price, P/E ratio, market cap, volume and dividend yield, so you can quickly find intraday and investment opportunities.' },
      { q: 'Is Arthika free to use?', a: 'Yes. Arthika offers a free AI stock screener, intraday movers, IPO and results calendars and AI insights. It is for educational purposes only and not investment advice.' },
      { q: 'Where does the market data come from?', a: 'Prices, gainers, losers and fundamentals are sourced from live NSE feeds and may be delayed. Always confirm on the exchange before trading.' },
    ],
  },
  {
    path: '/ai-stock-screener',
    aliases: ['/ai-screener', '/ai-stock-screening', '/stock-screener-ai', '/nse-ai-stock-screener'],
    canonical: '/ai-stock-screener',
    crumb: [{ name: 'Home', path: '/' }, { name: 'AI Stock Screener', path: '/ai-stock-screener' }],
    title: 'AI Stock Screener India 2026 — Free NSE AI Screener with Live Prices | Arthika',
    desc: 'Best free AI stock screener for NSE India. Screen stocks by P/E, dividend, volume and momentum, then get AI-powered insights on every share. Live prices, buy signals and market movers.',
    h1: 'AI Stock Screener for NSE India',
    intro: 'Screen 2000+ NSE stocks with live filters, then open any share for an AI-generated read on valuation, risks and what to watch. Arthika combines a powerful stock screener with Llama-powered equity insights — free on web and Android.',
    section: async () => {
      const [recs, list] = await Promise.all([
        stock.getRecommendations().catch(() => ({ buy: [] })),
        stock.getScreenerList({ filter: 'value', limit: 15 }).catch(() => []),
      ]);
      return `<h2>AI buy recommendations today</h2>${recommendTableHtml(recs.buy, 15)}` +
        `<h2>Value stocks for AI screening</h2>${stockTableHtml(list, 15)}`;
    },
    faq: [
      { q: 'What is the best AI stock screener in India?', a: 'Arthika is a free AI stock screener for NSE that filters live by P/E, dividend yield, volume and cap category, then provides AI insights on individual stocks. It is for education, not investment advice.' },
      { q: 'How does AI stock screening work?', a: 'You apply filters (value, dividend, momentum, large-cap) to the live NSE universe, shortlist candidates, then use AI insight on each stock for a plain-English summary of valuation and risks.' },
      { q: 'Is the Arthika AI stock screener free?', a: 'Yes. The web AI stock screener is free. The Android app includes free screening and capped AI insights; Pro unlocks unlimited AI reads.' },
    ],
    webApp: true,
  },
  {
    path: '/stock-screener',
    aliases: ['/screener', '/free-stock-screener', '/nse-stock-screener', '/indian-stock-screener', '/online-stock-screener'],
    canonical: '/stock-screener',
    crumb: [{ name: 'Home', path: '/' }, { name: 'Stock Screener', path: '/stock-screener' }],
    title: 'Free Stock Screener India — Screen NSE Stocks by P/E, Volume & Dividend | Arthika',
    desc: 'Free stock screener for NSE India. Filter 2000+ stocks by price, P/E, market cap, volume, dividend yield and momentum. Best online stock screener with live data and AI insights.',
    h1: 'Free Stock Screener for NSE India',
    intro: 'Screen 2000+ NSE-listed stocks in real time. Filter by value (low P/E), high dividend yield, high volume, large-cap and intraday momentum, then sort by market cap, price or change percentage to build your watchlist.',
    section: async () => {
      const list = await stock.getScreenerList({ filter: 'value', limit: 30 });
      return `<h2>Value stocks (low P/E) today</h2>${stockTableHtml(list, 30)}`;
    },
    faq: [
      { q: 'How do I screen stocks by P/E ratio?', a: 'Open the live stock screener and choose the Value filter to list NSE stocks trading at a low price-to-earnings ratio, then sort the results by market cap or change percentage.' },
      { q: 'Can I find high dividend yield stocks?', a: 'Yes. Use the High Dividend filter in the screener to rank NSE stocks by dividend yield.' },
      { q: 'Does the screener update live?', a: 'Yes, prices and change percentages refresh from live NSE feeds while the market is open.' },
    ],
  },
  {
    path: '/intraday-trades',
    aliases: ['/intraday'],
    canonical: '/intraday-trades',
    crumb: [{ name: 'Home', path: '/' }, { name: 'Intraday Trades', path: '/intraday-trades' }],
    title: 'Live Intraday Trades Today — NSE Most Active, Gainers & Volume Shockers | Arthika',
    desc: 'Track live intraday trades on NSE — most active stocks, top gainers, volume shockers and momentum movers updating in real time. Spot intraday trading opportunities today.',
    h1: 'Live Intraday Trades Today',
    intro: 'Follow live intraday trades across NSE — today’s most active stocks, biggest gainers, volume shockers and momentum breakouts updating in real time. Use these intraday movers alongside the screener and technical signals to plan your trades.',
    section: async () => {
      const vol = await stock.getScreenerList({ filter: 'volume', limit: 20 });
      const { gainers } = await stock.getTopGainerLoser();
      return `<h2>High volume intraday movers</h2>${stockTableHtml(vol, 20)}` +
        `<h2>Top intraday gainers</h2>${stockTableHtml(gainers, 10)}`;
    },
    faq: [
      { q: 'What are intraday trades?', a: 'Intraday trades are positions opened and closed within the same trading session. Traders watch most-active stocks, volume shockers and momentum movers to find intraday opportunities.' },
      { q: 'How do I find the most active stocks today?', a: 'Arthika ranks NSE stocks by traded volume so you can spot the most active and high-momentum stocks for intraday trading in real time.' },
    ],
  },
  {
    path: '/top-gainers',
    aliases: ['/gainers'],
    canonical: '/top-gainers',
    crumb: [{ name: 'Home', path: '/' }, { name: 'Top Gainers', path: '/top-gainers' }],
    title: 'Top Gainers Today — NSE Live Stock Gainers | Arthika',
    desc: 'NSE top gainers today with live prices and change %. See which Indian stocks are rising the most in real time and track intraday momentum.',
    h1: 'Top Gainers Today — NSE',
    intro: 'The biggest NSE gainers today, ranked by intraday change percentage and updated live. Track which Indian stocks are leading the market right now.',
    section: async () => {
      const { gainers } = await stock.getTopGainerLoser();
      return stockTableHtml(gainers, 30);
    },
    faq: [
      { q: 'Which stocks are the top gainers today?', a: 'Arthika lists the NSE stocks with the highest intraday percentage gains, refreshed live from the exchange feed.' },
    ],
  },
  {
    path: '/top-losers',
    aliases: ['/losers', '/nse-top-losers', '/top-losers-today', '/stock-losers', '/nse-losers', '/top-losers-nse'],
    canonical: '/top-losers',
    crumb: [{ name: 'Home', path: '/' }, { name: 'Top Losers', path: '/top-losers' }],
    title: 'Top Losers Today NSE — Highest Fall Shares Live | Arthika',
    desc: 'NSE top losers today — stocks with the highest fall in share price. Live % change, LTP and volume. Track top losers NSE right now.',
    h1: 'Top Losers Today — NSE',
    intro: 'NSE top losers today ranked by intraday % fall. See which Indian shares are down the most right now — refreshed live from the market feed.',
    section: async () => {
      const { losers } = await stock.getTopGainerLoser();
      return stockTableHtml(losers, 30);
    },
    faq: [
      { q: 'Which stocks are the top losers today on NSE?', a: 'Arthika lists NSE stocks with the largest intraday percentage declines, refreshed live from the exchange feed.' },
      { q: 'What does top losers NSE mean?', a: 'Top losers are stocks whose share price has fallen the most today versus the previous close, usually ranked by percentage change.' },
    ],
  },
  {
    path: '/ipo',
    aliases: ['/ipo-calendar', '/ipo-schedule', '/india-ipo-calendar'],
    canonical: '/ipo',
    crumb: [{ name: 'Home', path: '/' }, { name: 'IPO Calendar', path: '/ipo' }],
    title: 'IPO Calendar 2026 India — Upcoming IPO List, Open Today & Dates | Arthika',
    desc: 'Upcoming IPO in India 2026 — live IPO open today, forthcoming IPO list, open/close dates and price bands on NSE & BSE. Free IPO calendar.',
    h1: 'IPO Calendar — Upcoming & Live IPOs India',
    intro: 'Upcoming IPO list for India with live and recently listed issues on NSE/BSE — open and close dates, price bands and status so you can track every IPO this week and this month.',
    section: async () => {
      const ipos = await stock.getIpoCalendar();
      const rows = (ipos || []).slice(0, 30).map((r) => `<tr>
        <td>${esc(r.company_name || r.symbol)}</td><td>${esc(r.exchange || '')}</td>
        <td>${esc(r.ipo_status || '')}</td><td>${esc(r.start_date || '')}</td>
        <td>${esc(r.end_date || '')}</td><td>${esc(r.price_range || '')}</td></tr>`).join('');
      return rows ? `<table><thead><tr><th>Company</th><th>Exchange</th><th>Status</th><th>Open</th><th>Close</th><th>Price Band</th></tr></thead><tbody>${rows}</tbody></table>` : '';
    },
    faq: [
      { q: 'What is an upcoming IPO in India?', a: 'An upcoming IPO is a company planning to list on NSE/BSE. Arthika’s IPO calendar shows open/close dates, price bands and whether the issue is live, upcoming or listed.' },
      { q: 'Which IPOs are open today?', a: 'Check the Status column for live/open issues on the IPO calendar. Dates update as exchanges publish new schedules.' },
      { q: 'Where can I see the upcoming IPO list 2026?', a: 'Arthika lists forthcoming and live IPOs with dates and price bands in one IPO calendar for Indian markets.' },
    ],
  },
  {
    path: '/upcoming-ipo',
    aliases: [
      '/upcoming-ipos',
      '/upcoming-ipo-list',
      '/upcoming-ipo-in-india',
      '/upcoming-ipos-in-india',
      '/new-ipo',
      '/new-ipos',
      '/ipo-open-today',
      '/ipo-this-week',
      '/forthcoming-ipo',
      '/upcoming-ipo-2026',
    ],
    canonical: '/upcoming-ipo',
    crumb: [{ name: 'Home', path: '/' }, { name: 'Upcoming IPO', path: '/upcoming-ipo' }],
    title: 'Upcoming IPO in India — List, Open Today & This Week (2026) | Arthika',
    desc: 'Upcoming IPO list in India: IPO open today, forthcoming IPOs this week, new IPO dates and price bands on NSE/BSE. Free live IPO tracker.',
    h1: 'Upcoming IPO in India — List & Dates',
    intro: 'Looking for upcoming IPOs in India? Track IPO open today, this week’s new issues and forthcoming listings with open/close dates and price bands — updated from the exchange calendar.',
    section: async () => {
      const ipos = await stock.getIpoCalendar();
      const rows = (ipos || []).slice(0, 30).map((r) => `<tr>
        <td>${esc(r.company_name || r.symbol)}</td><td>${esc(r.exchange || '')}</td>
        <td>${esc(r.ipo_status || '')}</td><td>${esc(r.start_date || '')}</td>
        <td>${esc(r.end_date || '')}</td><td>${esc(r.price_range || '')}</td></tr>`).join('');
      return rows
        ? `<table><thead><tr><th>Company</th><th>Exchange</th><th>Status</th><th>Open</th><th>Close</th><th>Price Band</th></tr></thead><tbody>${rows}</tbody></table>
           <p><a href="/ipo">Full IPO calendar →</a></p>`
        : '';
    },
    faq: [
      { q: 'When is the next upcoming IPO in India?', a: 'Open the upcoming IPO list on Arthika — companies with upcoming or live status show start and end dates as published for NSE/BSE.' },
      { q: 'How do I find IPO open today?', a: 'Filter the table for live/open status, or check start and end dates that include today.' },
    ],
  },
  {
    path: '/results-calendar',
    aliases: ['/results'],
    canonical: '/results-calendar',
    crumb: [{ name: 'Home', path: '/' }, { name: 'Results Calendar', path: '/results-calendar' }],
    title: 'Q Results Calendar — Upcoming NSE Earnings Dates | Arthika',
    desc: 'Quarterly results calendar for NSE companies — upcoming board meetings and earnings announcement dates with live prices. Never miss an earnings date.',
    h1: 'Quarterly Results Calendar — NSE',
    intro: 'Upcoming quarterly earnings and board-meeting dates for NSE-listed companies, with live prices so you can prepare for results-day moves.',
    section: async () => {
      const r = await stock.getResultsCalendar();
      const rows = (r || []).slice(0, 30).map((x) => `<tr>
        <td><a href="/stocks/${esc(String(x.symbol || '').toLowerCase())}">${esc(x.symbol)} — ${esc(x.long_name || '')}</a></td>
        <td>${esc(x.meeting_date || '')}</td></tr>`).join('');
      return rows ? `<table><thead><tr><th>Company</th><th>Meeting Date</th></tr></thead><tbody>${rows}</tbody></table>` : '';
    },
    faq: [
      { q: 'What is a results calendar?', a: 'A results calendar shows upcoming board meeting and earnings announcement dates for listed companies so traders and investors can anticipate results-day volatility.' },
    ],
  },
  {
    path: '/fno-ban-list',
    aliases: ['/ban-list'],
    canonical: '/fno-ban-list',
    crumb: [{ name: 'Home', path: '/' }, { name: 'F&O Ban List', path: '/fno-ban-list' }],
    title: 'F&O Ban List Today — NSE Securities in Ban Period | Arthika',
    desc: 'Live NSE F&O ban list — securities in ban today, possible entrants and exits. Updated daily for derivatives traders.',
    h1: 'F&O Ban List Today — NSE',
    intro: 'The NSE F&O ban list updated for today — securities currently in the ban period plus possible entrants and exits, essential for derivatives traders managing position limits.',
    section: async () => {
      const b = await stock.getBanList();
      const inBan = (b?.securities_ban_result || []).slice(0, 40)
        .map((x) => `<li>${esc(x.symbol_name)}</li>`).join('');
      return inBan ? `<h2>Securities in ban today</h2><ul>${inBan}</ul>` : '';
    },
    faq: [
      { q: 'What is the F&O ban list?', a: 'The F&O ban list contains derivatives contracts that have crossed 95% of market-wide position limits. Fresh positions are barred until open interest falls back below the threshold.' },
    ],
  },
  {
    path: '/stocks',
    aliases: ['/nse-stocks'],
    canonical: '/stocks',
    crumb: [{ name: 'Home', path: '/' }, { name: 'NSE Stocks', path: '/stocks' }],
    title: 'NSE Stock List — Live Share Prices, P/E & Market Cap | Arthika',
    desc: 'Browse 2000+ NSE stocks with live share prices, P/E ratio, market cap and dividend yield. Open any stock for fundamentals, technicals, shareholding and AI insights.',
    h1: 'NSE Stock List — Live Prices',
    intro: 'Browse the full list of NSE-listed stocks with live prices, P/E ratios, market caps and dividend yields. Open any stock for detailed fundamentals, technicals, shareholding and an AI read.',
    section: async () => {
      const list = await stock.getScreenerList({ filter: 'largecap', limit: 40 });
      return `<h2>Large-cap NSE stocks</h2>${stockTableHtml(list, 40)}`;
    },
    faq: [
      { q: 'How many stocks can I screen on Arthika?', a: 'Arthika covers 2000+ NSE-listed stocks with live prices and key fundamentals, all searchable and filterable.' },
    ],
  },
  {
    path: '/global-markets',
    aliases: ['/discover/global', '/world-markets', '/global-stock-markets'],
    canonical: '/global-markets',
    crumb: [{ name: 'Home', path: '/' }, { name: 'Global Markets', path: '/global-markets' }],
    title: 'Global Markets Today — World Indices, US, Europe & Asia Live | Arthika',
    desc: 'Global stock markets today — live world indices, US Dow & Nasdaq, Europe, Asia and bond yields. Track international markets alongside NSE India on Arthika.',
    h1: 'Global Markets Today — World Indices Live',
    intro: 'Track global stock markets alongside NSE — US indices, European bourses, Asian markets and bond yields updating live. Use global market moves to contextualise Indian equities and sector rotation.',
    section: async () => {
      const data = await stock.getGlobalMarket();
      return globalTableHtml(data, 40);
    },
    faq: [
      { q: 'How do global markets affect Indian stocks?', a: 'Overnight moves in US and Asian indices often set the tone for NSE opening. FIIs also react to global risk sentiment — watch both on Arthika before the Indian session.' },
      { q: 'Which global indices can I track on Arthika?', a: 'Arthika shows major world indices and bond benchmarks with live last price, change % and 52-week range.' },
    ],
  },
  {
    path: '/commodity-prices',
    aliases: ['/discover/commodities', '/commodities', '/gold-crude-prices'],
    canonical: '/commodity-prices',
    crumb: [{ name: 'Home', path: '/' }, { name: 'Commodity Prices', path: '/commodity-prices' }],
    title: 'Commodity Prices Today — Gold, Silver, Crude Oil & USD/INR Live | Arthika',
    desc: 'Live commodity prices today — gold, silver, crude oil, natural gas and major currency pairs. Track commodities and FX that move Indian energy, metal and rupee stocks.',
    h1: 'Commodity Prices & Currencies Today',
    intro: 'Live commodity and currency prices — gold, silver, crude, gas and USD/INR among others. Energy and metal commodities directly impact NSE sectors like oil & gas, metals and FMCG input costs.',
    section: async () => {
      const data = await stock.getCommodities();
      return commoditiesTableHtml(data, 35);
    },
    faq: [
      { q: 'Why track commodity prices for stock investing?', a: 'Crude and metal prices affect margins for energy, paint, airline and metal stocks. Gold and USD/INR influence safe-haven flows and import-heavy sectors.' },
      { q: 'Are commodity prices live on Arthika?', a: 'Commodity and FX quotes refresh regularly from market data feeds. Confirm exact levels before trading derivatives or commodities.' },
    ],
  },
  {
    path: '/news',
    aliases: ['/market-news', '/stock-news'],
    canonical: '/news',
    crumb: [{ name: 'Home', path: '/' }, { name: 'News', path: '/news' }],
    title: 'Stock Market News India Today — NSE, IPO, Commodities & Global Headlines | Arthika',
    desc: 'Latest Indian stock market news — Nifty, Sensex, IPO, earnings, commodities, global markets and AI investing headlines aggregated from top finance sources.',
    h1: 'Stock Market News India Today',
    intro: 'Latest headlines on Indian equities, IPOs, earnings, commodities, global markets and fintech — aggregated from Moneycontrol, Economic Times, Livemint, CNBC, Reuters cues and more. Updated throughout the trading day.',
    section: async () => {
      const { getNews, getNewsTopics } = require('./news');
      const items = await getNews(30);
      const topics = getNewsTopics()
        .map((t) => `<li><a href="/news/topic/${t.slug}">${esc(t.linkText)}</a></li>`)
        .join('');
      return `${newsListHtml(items, 30)}
        <nav aria-label="News topics"><h2>Browse by topic</h2><ul>${topics}</ul></nav>`;
    },
    faq: [
      { q: 'Where does Arthika get stock market news?', a: 'Headlines are aggregated from public RSS feeds including Moneycontrol, Economic Times, Livemint, Business Standard, CNBC, BBC Business, MarketWatch and Google News finance queries for India and global markets.' },
      { q: 'Is market news updated live?', a: 'News refreshes every few minutes during market hours. Open any headline to read the full story on the original publisher site.' },
    ],
  },
];

/* =================================================================== *
 *  PROGRAMMATIC SEO — auto-generated, data-driven landing pages.
 *  Every page below renders live data + distinct copy + FAQ + JSON-LD,
 *  and is auto-added to the sitemap. Adding an entry = a new ranked page.
 * =================================================================== */

let _uni = { t: 0, v: [] };
async function universe() {
  if (Date.now() - _uni.t < 120000 && _uni.v.length) return _uni.v;
  try {
    const v = await stock.getStockUniverse();
    if (v && v.length) _uni = { t: Date.now(), v };
  } catch (_) { /* keep stale */ }
  return _uni.v;
}
function bySymbols(list, symbols) {
  const map = new Map(list.map((x) => [x.symbol, x]));
  return symbols.map((s) => map.get(String(s).toUpperCase())).filter(Boolean);
}

/* ---- Theme screens (filter the live universe) ---- */
const THEMES = [
  {
    slug: 'high-dividend-stocks',
    aliases: ['best-dividend-stocks', 'dividend-stocks'],
    linkText: 'High Dividend Stocks',
    title: 'High Dividend Stocks in India 2026 — Best NSE Dividend Yield Stocks | Arthika',
    desc: 'Best high dividend yield stocks on NSE India, ranked live by dividend yield with price, P/E and market cap. Find the top dividend-paying Indian stocks today.',
    h1: 'High Dividend Yield Stocks — NSE India',
    intro: 'The highest dividend-yielding stocks on the NSE, ranked live by dividend yield. Dividend stocks can deliver steady passive income; always check payout consistency, earnings cover and balance-sheet strength before investing.',
    faq: [
      { q: 'Which Indian stocks have the highest dividend yield?', a: 'Arthika ranks NSE-listed stocks live by dividend yield. The list above shows the current top dividend-yield stocks with their price, P/E and market cap.' },
      { q: 'Are high dividend stocks a good investment?', a: 'High dividend stocks can provide regular income, but a very high yield can signal a falling price or unsustainable payout. Review earnings, payout ratio and debt before buying.' },
    ],
    pick: (l) => l.filter((x) => x.dividend_yield > 0).sort((a, b) => b.dividend_yield - a.dividend_yield),
  },
  {
    slug: 'value-stocks',
    aliases: ['low-pe-stocks', 'undervalued-stocks'],
    linkText: 'Value (Low P/E) Stocks',
    title: 'Undervalued Low P/E Stocks NSE India 2026 — Value Stock Screener | Arthika',
    desc: 'Undervalued NSE stocks trading at a low price-to-earnings ratio, ranked live. Find value stocks in India with low P/E, plus market cap and dividend yield.',
    h1: 'Undervalued Low P/E Value Stocks — NSE',
    intro: 'NSE stocks trading at a low price-to-earnings (P/E) ratio, ranked live from cheapest. A low P/E can indicate a value opportunity — but confirm growth, debt and sector context, as some low-P/E stocks are cheap for a reason.',
    faq: [
      { q: 'What are low P/E value stocks?', a: 'Value stocks trade at a low price relative to earnings (P/E ratio). Investors look for fundamentally sound companies whose price has lagged, expecting the gap to close over time.' },
      { q: 'How do I find undervalued stocks in India?', a: 'Use Arthika’s value screen above, which ranks NSE stocks by low P/E in real time, then check fundamentals before investing.' },
    ],
    pick: (l) => l.filter((x) => x.pe > 0 && x.pe < 20).sort((a, b) => a.pe - b.pe),
  },
  {
    slug: 'large-cap-stocks',
    aliases: ['largecap-stocks'],
    linkText: 'Large Cap Stocks',
    title: 'Large Cap Stocks List NSE India 2026 — Top Large Cap Shares | Arthika',
    desc: 'List of large cap stocks on NSE India ranked by market capitalisation, with live price, P/E and dividend yield. Explore India’s biggest large-cap companies.',
    h1: 'Large Cap Stocks List — NSE India',
    intro: 'India’s largest companies by market capitalisation, ranked live. Large-cap stocks are typically more stable and liquid, making them core holdings for long-term portfolios.',
    faq: [
      { q: 'What is a large cap stock?', a: 'Large cap stocks are companies with very high market capitalisation (broadly the top 100 listed firms). They tend to be more stable and liquid than mid or small caps.' },
    ],
    pick: (l) => l.filter((x) => /large/i.test(x.cap_category || '')).sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0)),
  },
  {
    slug: 'mid-cap-stocks',
    aliases: ['midcap-stocks'],
    linkText: 'Mid Cap Stocks',
    title: 'Mid Cap Stocks List NSE India 2026 — Best Mid Cap Shares | Arthika',
    desc: 'List of mid cap stocks on NSE India ranked by market cap with live price, P/E and dividend yield. Discover India’s top mid-cap companies for growth.',
    h1: 'Mid Cap Stocks List — NSE India',
    intro: 'Mid-cap NSE companies ranked live by market capitalisation. Mid caps can offer higher growth than large caps with more volatility — useful for investors seeking the next leaders.',
    faq: [
      { q: 'What is a mid cap stock?', a: 'Mid cap stocks sit between large and small caps by market capitalisation (broadly ranks 101–250). They balance growth potential with moderate risk.' },
    ],
    pick: (l) => l.filter((x) => /mid/i.test(x.cap_category || '')).sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0)),
  },
  {
    slug: 'small-cap-stocks',
    aliases: ['smallcap-stocks'],
    linkText: 'Small Cap Stocks',
    title: 'Small Cap Stocks List NSE India 2026 — High Growth Small Caps | Arthika',
    desc: 'List of small cap stocks on NSE India with live price, market cap, P/E and dividend yield. Find high-growth, high-risk small-cap shares in India.',
    h1: 'Small Cap Stocks List — NSE India',
    intro: 'Small-cap NSE companies ranked live by market capitalisation. Small caps can multiply quickly but carry higher risk and lower liquidity — size positions carefully.',
    faq: [
      { q: 'Are small cap stocks high risk?', a: 'Yes. Small caps can deliver outsized returns but are more volatile and less liquid than large or mid caps. Diversify and research thoroughly.' },
    ],
    pick: (l) => l.filter((x) => /small/i.test(x.cap_category || '')).sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0)),
  },
  {
    slug: 'most-active-stocks',
    aliases: ['high-volume-stocks', 'most-traded-stocks'],
    linkText: 'Most Active Stocks',
    title: 'Most Active Stocks NSE Today — Highest Volume Shares Live | Arthika',
    desc: 'Most active stocks on NSE today by traded volume, updating live. Track the highest-volume, most-traded Indian shares for intraday momentum.',
    h1: 'Most Active Stocks Today — NSE by Volume',
    intro: 'The most active NSE stocks today, ranked live by traded volume. High volume signals strong participation and is a key input for intraday and breakout trading.',
    faq: [
      { q: 'What are the most active stocks today?', a: 'Most active stocks are those with the highest traded volume in the session. Arthika ranks NSE stocks live by volume so you can spot where the action is.' },
    ],
    pick: (l) => l.slice().sort((a, b) => (b.volume || 0) - (a.volume || 0)),
  },
  {
    slug: 'penny-stocks',
    aliases: ['penny-stocks-india', 'best-penny-stocks'],
    linkText: 'Penny Stocks',
    title: 'Penny Stocks India 2026 — NSE Stocks Under ₹50 Live List | Arthika',
    desc: 'Live list of penny stocks in India under ₹50 on NSE, ranked by volume with price and market cap. Explore low-price Indian shares (high risk).',
    h1: 'Penny Stocks India — NSE Under ₹50',
    intro: 'NSE-listed penny stocks priced under ₹50, ranked live by traded volume. Penny stocks are highly speculative and volatile — they can move sharply in both directions, so invest only what you can afford to lose.',
    faq: [
      { q: 'What are penny stocks?', a: 'Penny stocks are low-priced shares (here, under ₹50) of small companies. They are high-risk and volatile, often with low liquidity and limited disclosures.' },
      { q: 'Are penny stocks a good investment?', a: 'Penny stocks can deliver large gains but also large losses. They are speculative; research fundamentals and never over-allocate.' },
    ],
    pick: (l) => l.filter((x) => x.ltp > 0 && x.ltp < 50).sort((a, b) => (b.volume || 0) - (a.volume || 0)),
  },
];

/* ---- Sectors (curated NSE constituents → live data) ---- */
const SECTORS = [
  { slug: 'it', name: 'IT', linkText: 'IT Stocks', kw: 'IT & software',
    symbols: ['INFY','TCS','WIPRO','HCLTECH','TECHM','LTIM','MPHASIS','PERSISTENT','COFORGE','LTTS','OFSS','KPITTECH'] },
  { slug: 'bank', name: 'Banking', linkText: 'Bank Stocks', kw: 'banking',
    symbols: ['HDFCBANK','ICICIBANK','SBIN','KOTAKBANK','AXISBANK','INDUSINDBK','BANKBARODA','PNB','IDFCFIRSTB','FEDERALBNK','AUBANK','CANBK'] },
  { slug: 'pharma', name: 'Pharma', linkText: 'Pharma Stocks', kw: 'pharmaceutical',
    symbols: ['SUNPHARMA','DRREDDY','CIPLA','DIVISLAB','AUROPHARMA','LUPIN','TORNTPHARM','ALKEM','BIOCON','ZYDUSLIFE','MANKIND','GLENMARK'] },
  { slug: 'auto', name: 'Auto', linkText: 'Auto Stocks', kw: 'automobile',
    symbols: ['TATAMOTORS','M&M','MARUTI','BAJAJ-AUTO','EICHERMOT','HEROMOTOCO','TVSMOTOR','ASHOKLEY','BOSCHLTD','MOTHERSON','BHARATFORG','BALKRISIND'] },
  { slug: 'fmcg', name: 'FMCG', linkText: 'FMCG Stocks', kw: 'FMCG & consumer',
    symbols: ['HINDUNILVR','ITC','NESTLEIND','BRITANNIA','DABUR','MARICO','GODREJCP','COLPAL','TATACONSUM','VBL','UBL','EMAMILTD'] },
  { slug: 'energy', name: 'Energy & Power', linkText: 'Energy Stocks', kw: 'energy & power',
    symbols: ['RELIANCE','ONGC','NTPC','POWERGRID','COALINDIA','IOC','BPCL','GAIL','ADANIGREEN','TATAPOWER','ADANIPOWER','NHPC'] },
  { slug: 'metal', name: 'Metal', linkText: 'Metal Stocks', kw: 'metals & mining',
    symbols: ['TATASTEEL','JSWSTEEL','HINDALCO','VEDL','JINDALSTEL','SAIL','NMDC','HINDZINC','NATIONALUM','APLAPOLLO','JSL','RATNAMANI'] },
  { slug: 'realty', name: 'Realty', linkText: 'Realty Stocks', kw: 'real estate',
    symbols: ['DLF','GODREJPROP','OBEROIRLTY','PRESTIGE','PHOENIXLTD','BRIGADE','SOBHA','LODHA','MAHLIFE','SUNTECK'] },
  { slug: 'nbfc', name: 'NBFC & Finance', linkText: 'NBFC & Finance Stocks', kw: 'NBFC & financial services',
    symbols: ['BAJFINANCE','BAJAJFINSV','CHOLAFIN','SHRIRAMFIN','MUTHOOTFIN','LICHSGFIN','PFC','RECLTD','SBICARD','HDFCLIFE','SBILIFE','ICICIGI'] },
  { slug: 'infra', name: 'Infra & Capital Goods', linkText: 'Infra Stocks', kw: 'infrastructure & capital goods',
    symbols: ['LT','ADANIPORTS','ULTRACEMCO','GRASIM','SHREECEM','AMBUJACEM','ACC','SIEMENS','ABB','BHEL','CUMMINSIND','BEL'] },
];

/* ---- Indices (curated constituents → live data) ---- */
const INDICES = [
  { slug: 'nifty-50', name: 'Nifty 50', kw: 'Nifty 50',
    symbols: ['RELIANCE','HDFCBANK','ICICIBANK','INFY','TCS','ITC','LT','BHARTIARTL','SBIN','AXISBANK','KOTAKBANK','HINDUNILVR','BAJFINANCE','M&M','MARUTI','SUNPHARMA','NTPC','TATAMOTORS','HCLTECH','POWERGRID','TITAN','ULTRACEMCO','ASIANPAINT','WIPRO','ADANIENT','ADANIPORTS','ONGC','COALINDIA','NESTLEIND','TATASTEEL','JSWSTEEL','BAJAJFINSV','GRASIM','HINDALCO','TECHM','DRREDDY','CIPLA','BRITANNIA','EICHERMOT','HEROMOTOCO','DIVISLAB','APOLLOHOSP','BPCL','TATACONSUM','INDUSINDBK','BAJAJ-AUTO','SBILIFE','HDFCLIFE','LTIM','SHRIRAMFIN'] },
  { slug: 'nifty-bank', name: 'Nifty Bank', kw: 'Bank Nifty',
    symbols: ['HDFCBANK','ICICIBANK','SBIN','KOTAKBANK','AXISBANK','INDUSINDBK','BANKBARODA','PNB','IDFCFIRSTB','FEDERALBNK','AUBANK','CANBK'] },
  { slug: 'nifty-it', name: 'Nifty IT', kw: 'Nifty IT',
    symbols: ['INFY','TCS','WIPRO','HCLTECH','TECHM','LTIM','MPHASIS','PERSISTENT','COFORGE','LTTS'] },
  { slug: 'nifty-pharma', name: 'Nifty Pharma', kw: 'Nifty Pharma',
    symbols: ['SUNPHARMA','DRREDDY','CIPLA','DIVISLAB','AUROPHARMA','LUPIN','TORNTPHARM','ALKEM','BIOCON','ZYDUSLIFE'] },
  { slug: 'nifty-auto', name: 'Nifty Auto', kw: 'Nifty Auto',
    symbols: ['TATAMOTORS','M&M','MARUTI','BAJAJ-AUTO','EICHERMOT','HEROMOTOCO','TVSMOTOR','ASHOKLEY','BOSCHLTD','MOTHERSON'] },
  { slug: 'nifty-fmcg', name: 'Nifty FMCG', kw: 'Nifty FMCG',
    symbols: ['HINDUNILVR','ITC','NESTLEIND','BRITANNIA','DABUR','MARICO','GODREJCP','COLPAL','TATACONSUM','VBL'] },
];

/**
 * Brand share-price landing pages for high-intent queries
 * ("hdfc bank share price", "infosys stock price", …).
 * Each brand gets /{slug}-share-price + /{slug}-stock-price (+ /stocks/{slug} when needed).
 */
const SHARE_PRICE_BRANDS = [
  { symbol: 'ETERNAL', brand: 'Zomato', note: 'Zomato trades as NSE:ETERNAL',
    slugs: ['zomato'], faqExtra: [{ q: 'Is Zomato the same as Eternal on NSE?', a: 'Yes. Zomato Limited trades on NSE under the ticker ETERNAL after the company rebrand. Share price quotes for Zomato and Eternal refer to the same stock.' }] },
  { symbol: 'RELIANCE', brand: 'Reliance', slugs: ['reliance', 'reliance-industries'] },
  { symbol: 'HDFCBANK', brand: 'HDFC Bank', slugs: ['hdfc-bank', 'hdfcbank'] },
  { symbol: 'ICICIBANK', brand: 'ICICI Bank', slugs: ['icici-bank', 'icicibank'] },
  { symbol: 'INFY', brand: 'Infosys', slugs: ['infosys', 'infy'] },
  { symbol: 'TCS', brand: 'TCS', slugs: ['tcs', 'tata-consultancy'] },
  { symbol: 'ITC', brand: 'ITC', slugs: ['itc'] },
  { symbol: 'LT', brand: 'Larsen & Toubro', slugs: ['larsen-toubro', 'lt'] },
  { symbol: 'BHARTIARTL', brand: 'Bharti Airtel', slugs: ['airtel', 'bharti-airtel'] },
  { symbol: 'SBIN', brand: 'SBI', slugs: ['sbi', 'state-bank-of-india'] },
  { symbol: 'AXISBANK', brand: 'Axis Bank', slugs: ['axis-bank', 'axisbank'] },
  { symbol: 'KOTAKBANK', brand: 'Kotak Bank', slugs: ['kotak-bank', 'kotak', 'kotak-mahindra-bank'] },
  { symbol: 'HINDUNILVR', brand: 'Hindustan Unilever', slugs: ['hindustan-unilever', 'hul'] },
  { symbol: 'BAJFINANCE', brand: 'Bajaj Finance', slugs: ['bajaj-finance'] },
  { symbol: 'M&M', brand: 'Mahindra & Mahindra', slugs: ['mahindra', 'mahindra-and-mahindra', 'm-and-m'] },
  { symbol: 'MARUTI', brand: 'Maruti Suzuki', slugs: ['maruti', 'maruti-suzuki'] },
  { symbol: 'SUNPHARMA', brand: 'Sun Pharma', slugs: ['sun-pharma', 'sun-pharmaceutical'] },
  { symbol: 'NTPC', brand: 'NTPC', slugs: ['ntpc'] },
  { symbol: 'TATAMOTORS', brand: 'Tata Motors', slugs: ['tata-motors'] },
  { symbol: 'HCLTECH', brand: 'HCL Tech', slugs: ['hcl-tech', 'hcltech', 'hcl'] },
  { symbol: 'POWERGRID', brand: 'Power Grid', slugs: ['power-grid', 'powergrid'] },
  { symbol: 'TITAN', brand: 'Titan', slugs: ['titan', 'titan-company'] },
  { symbol: 'ULTRACEMCO', brand: 'UltraTech Cement', slugs: ['ultratech', 'ultratech-cement', 'ultra-tech-cement'] },
  { symbol: 'ASIANPAINT', brand: 'Asian Paints', slugs: ['asian-paints', 'asianpaints'] },
  { symbol: 'WIPRO', brand: 'Wipro', slugs: ['wipro'] },
  { symbol: 'ADANIENT', brand: 'Adani Enterprises', slugs: ['adani-enterprises', 'adani-enterprise'] },
  { symbol: 'ADANIPORTS', brand: 'Adani Ports', slugs: ['adani-ports', 'adani-port'] },
  { symbol: 'ONGC', brand: 'ONGC', slugs: ['ongc'] },
  { symbol: 'COALINDIA', brand: 'Coal India', slugs: ['coal-india', 'coalindia'] },
  { symbol: 'NESTLEIND', brand: 'Nestle India', slugs: ['nestle', 'nestle-india'] },
  { symbol: 'TATASTEEL', brand: 'Tata Steel', slugs: ['tata-steel', 'tatasteel'] },
  { symbol: 'JSWSTEEL', brand: 'JSW Steel', slugs: ['jsw-steel', 'jswsteel'] },
  { symbol: 'BAJAJFINSV', brand: 'Bajaj Finserv', slugs: ['bajaj-finserv'] },
  { symbol: 'GRASIM', brand: 'Grasim', slugs: ['grasim', 'grasim-industries'] },
  { symbol: 'HINDALCO', brand: 'Hindalco', slugs: ['hindalco'] },
  { symbol: 'TECHM', brand: 'Tech Mahindra', slugs: ['tech-mahindra', 'techmahindra'] },
  { symbol: 'DRREDDY', brand: "Dr Reddy's", slugs: ['dr-reddy', 'dr-reddys', 'dr-reddy-laboratories'] },
  { symbol: 'CIPLA', brand: 'Cipla', slugs: ['cipla'] },
  { symbol: 'BRITANNIA', brand: 'Britannia', slugs: ['britannia', 'britannia-industries'] },
  { symbol: 'EICHERMOT', brand: 'Eicher Motors', slugs: ['eicher', 'eicher-motors'] },
  { symbol: 'HEROMOTOCO', brand: 'Hero MotoCorp', slugs: ['hero-motocorp', 'hero'] },
  { symbol: 'DIVISLAB', brand: "Divi's Lab", slugs: ['divis-lab', 'divis-laboratories', 'divis'] },
  { symbol: 'APOLLOHOSP', brand: 'Apollo Hospitals', slugs: ['apollo-hospitals', 'apollo-hospital'] },
  { symbol: 'BPCL', brand: 'BPCL', slugs: ['bpcl', 'bharat-petroleum'] },
  { symbol: 'TATACONSUM', brand: 'Tata Consumer', slugs: ['tata-consumer', 'tata-consumer-products'] },
  { symbol: 'INDUSINDBK', brand: 'IndusInd Bank', slugs: ['indusind-bank', 'indusind'] },
  { symbol: 'BAJAJ-AUTO', brand: 'Bajaj Auto', slugs: ['bajaj-auto'] },
  { symbol: 'SBILIFE', brand: 'SBI Life', slugs: ['sbi-life', 'sbi-life-insurance'] },
  { symbol: 'HDFCLIFE', brand: 'HDFC Life', slugs: ['hdfc-life', 'hdfc-life-insurance'] },
  { symbol: 'LTIM', brand: 'LTIMindtree', slugs: ['ltimindtree', 'lti-mindtree', 'ltim'] },
  { symbol: 'SHRIRAMFIN', brand: 'Shriram Finance', slugs: ['shriram-finance', 'shriramfin'] },
];

function sharePricePaths(entry) {
  const paths = [];
  const symLower = String(entry.symbol).toLowerCase().replace(/&/g, '');
  for (const slug of entry.slugs) {
    paths.push(`/${slug}-share-price`, `/${slug}-stock-price`);
    if (slug !== symLower) paths.push(`/stocks/${slug}`);
  }
  // Always include ticker share-price vanity too (reliance already covered; eternal needs zomato)
  if (!entry.slugs.includes(symLower)) {
    paths.push(`/${symLower}-share-price`, `/${symLower}-stock-price`);
  }
  return [...new Set(paths)];
}

/**
 * What we can truthfully say about a stock right now. A figure the feed didn't send (or a P/E of 0, which only means
 * "no earnings figure") is left out rather than shown as "—".
 */
function stockFacts(q = {}, ret = {}) {
  const pos = (v) => num(v) > 0;
  const has = (v) => v !== null && v !== undefined && v !== '' && !Number.isNaN(num(v));
  const move = (v) => (num(v) === 0 ? 'unchanged' : `${num(v) > 0 ? 'up' : 'down'} ${fmt(Math.abs(num(v)))}%`);
  const f = {};
  if (pos(q.ltp)) f.price = `₹${fmt(q.ltp)}`;
  if (f.price && has(q.change_percent)) f.move = move(q.change_percent);
  if (pos(q.open) && pos(q.high) && pos(q.low)) f.range = `₹${fmt(q.open)} / ₹${fmt(q.high)} / ₹${fmt(q.low)}`;
  if (pos(q.low52) && pos(q.high52)) f.year = [`₹${fmt(q.low52)}`, `₹${fmt(q.high52)}`];
  if (pos(q.market_cap)) f.mcap = `₹${fmt(q.market_cap, 0)} crore`;
  if (pos(q.pe)) f.pe = fmt(q.pe);
  if (pos(q.dividend_yield)) f.dividend = `${fmt(q.dividend_yield)}%`;
  f.returns = [['1 week', ret.return_5d], ['1 month', ret.return_1m], ['1 year', ret.return_1y]].filter(([, v]) => has(v)).map(([k, v]) => [k, move(v)]);
  return f;
}

const joinAnd = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}` : a[0] || '');

/** One or two sentences that answer "what is the share price of X today". */
function stockOpening(display, sym, f) {
  if (!f.price) return `We don't have an NSE price for ${display} right now.`;
  const extra = [f.mcap && `a market cap of ${f.mcap}`, f.pe && `a P/E of ${f.pe}`, f.dividend && `a dividend yield of ${f.dividend}`].filter(Boolean);
  const year = f.returns.find(([k]) => k === '1 year');
  return `${display} share price is ${f.price}${f.move ? `, ${f.move} today` : ''} (NSE: ${sym}).`
    + (extra.length ? ` It has ${joinAnd(extra)}.` : '')
    + (year && year[1] !== 'unchanged' ? ` The share is ${year[1]} over one year.` : '');
}

/* ---- Generic renderer for a data-backed listing page ---- */
function renderListing(res, { canonical, title, desc, h1, crumb, intro, items, faq, ldName }) {
  const table = stockTableHtml(items, 50);
  const safeTable = table || '<p>Live data is updating — please refresh shortly.</p>';
  const jsonLd = [websiteLd(), orgLd(), breadcrumbLd(crumb)];
  if (faq) jsonLd.push(faqLd(faq));
  if (items && items.length) jsonLd.push(itemListLd(items, ldName || h1));
  const bodyHtml = `<h1>${esc(h1)}</h1><p>${esc(intro)}</p>${safeTable}${faqHtml(faq)}`;
  res.type('html').send(injectSEO(readIndex(), {
    title, description: desc, canonical: SITE_URL + canonical, jsonLd, bodyHtml,
  }));
}

function renderDirectory(res, { canonical, title, desc, h1, crumb, intro, listHtml }) {
  const jsonLd = [websiteLd(), orgLd(), breadcrumbLd(crumb)];
  const bodyHtml = `<h1>${esc(h1)}</h1><p>${esc(intro)}</p>${listHtml}`;
  res.type('html').send(injectSEO(readIndex(), {
    title, description: desc, canonical: SITE_URL + canonical, jsonLd, bodyHtml,
  }));
}

function buildHub(hub) {
  return async (req, res) => {
    let section = '';
    let listForLd = [];
    try {
      section = await hub.section();
    } catch (_) { section = ''; }
    try {
      if (/gainer/i.test(hub.path)) listForLd = (await stock.getTopGainerLoser()).gainers;
      else if (/loser/i.test(hub.path)) listForLd = (await stock.getTopGainerLoser()).losers;
    } catch (_) {}
    const canonical = SITE_URL + hub.canonical;
    const jsonLd = [websiteLd(), orgLd(), breadcrumbLd(hub.crumb)];
    if (hub.path === '/') jsonLd.push(appLd(), webAppLd());
    if (hub.webApp) jsonLd.push(webAppLd());
    if (hub.faq) jsonLd.push(faqLd(hub.faq));
    if (listForLd.length) jsonLd.push(itemListLd(listForLd, hub.h1));
    const bodyHtml = `<h1>${esc(hub.h1)}</h1><p>${esc(hub.intro)}</p>${section}${faqHtml(hub.faq)}`;
    res.type('html').send(injectSEO(readIndex(), {
      title: hub.title, description: hub.desc, canonical, jsonLd, bodyHtml,
    }));
  };
}

function registerSEOPages(app) {
  for (const hub of HUBS) {
    const handler = buildHub(hub);
    app.get(hub.path, handler);
    for (const alias of hub.aliases || []) app.get(alias, handler);
  }

  /* ---- News topic pages (/news/topic/:slug) — auto RSS + sitemap ---- */
  try {
    const { getNewsTopics, getNewsByTags } = require('./news');
    for (const topic of getNewsTopics()) {
      const crumb = [
        { name: 'Home', path: '/' },
        { name: 'News', path: '/news' },
        { name: topic.linkText, path: `/news/topic/${topic.slug}` },
      ];
      const handler = async (req, res) => {
        try {
          const items = await getNewsByTags(topic.tags, 35);
          const faq = [
            { q: `What is covered in ${topic.linkText}?`, a: topic.desc },
            { q: 'How often is this page updated?', a: 'Feeds refresh roughly every 10 minutes. New headlines appear as publishers publish them.' },
          ];
          const bodyHtml = `<h1>${esc(topic.h1)}</h1>
            <p>${esc(topic.intro)}</p>
            ${newsListHtml(items, 35) || '<p>Headlines are refreshing — check back shortly.</p>'}
            <p>Headlines auto-refresh from Indian and global finance RSS feeds. Educational only — not investment advice.</p>
            <p><a href="/pricing/">Go Pro</a> for ad-free browsing and full AI stock insights · <a href="/news">All news</a></p>
            ${faqHtml(faq)}`;
          const jsonLd = [websiteLd(), orgLd(), breadcrumbLd(crumb), faqLd(faq)];
          res.set('Cache-Control', 'public, max-age=300');
          res.type('html').send(injectSEO(readIndex(), {
            title: topic.title,
            description: topic.desc,
            canonical: SITE_URL + `/news/topic/${topic.slug}`,
            jsonLd,
            bodyHtml,
          }));
        } catch (_) {
          res.redirect('/news');
        }
      };
      app.get(`/news/topic/${topic.slug}`, handler);
      for (const a of topic.aliases || []) {
        app.get(`/news/topic/${a}`, handler);
        app.get(`/news/${a}`, (_req, res) => res.redirect(301, `/news/topic/${topic.slug}`));
      }
    }
  } catch (_) { /* news module optional at boot */ }

  /* ---- Theme screen pages (/high-dividend-stocks, /value-stocks, …) ---- */
  for (const t of THEMES) {
    const handler = async (req, res) => {
      const list = await universe();
      const items = t.pick(list).slice(0, 50);
      renderListing(res, {
        canonical: `/${t.slug}`,
        title: t.title,
        desc: t.desc,
        h1: t.h1,
        crumb: [{ name: 'Home', path: '/' }, { name: 'Screeners', path: '/screeners' }, { name: t.linkText, path: `/${t.slug}` }],
        intro: t.intro,
        items,
        faq: t.faq,
        ldName: t.h1,
      });
    };
    app.get(`/${t.slug}`, handler);
    for (const a of t.aliases || []) app.get(`/${a}`, handler);
  }

  /* ---- Sector pages (/stocks/sector/:slug) ---- */
  const sectorTitle = (sec) => {
    if (sec.slug === 'bank') {
      return {
        title: 'Banking Stocks List India — Best Bank Stocks & Share Prices Live | Arthika',
        desc: 'Best banking stocks in India with live share prices — HDFC Bank, ICICI, SBI, Kotak and more. Banking sector stocks list NSE with P/E and market cap.',
        h1: 'Banking Stocks List — NSE India',
        intro: 'Best bank stocks and banking sector shares on the NSE — live prices, P/E, market cap and dividend yield. Compare HDFC Bank, ICICI Bank, SBI and other top banking stocks in India.',
      };
    }
    if (sec.slug === 'pharma') {
      return {
        title: 'Top Pharma Stocks in India — NSE Pharma Share List Live | Arthika',
        desc: 'Top pharma stocks in India with live share prices — Sun Pharma, Dr Reddy’s, Cipla and more. NSE pharmaceutical companies list with P/E and market cap.',
        h1: 'Top Pharma Stocks in India — NSE',
        intro: 'Leading pharmaceutical company shares on the NSE with live prices and valuations. Track top pharma stocks in India and open any name for deeper analysis.',
      };
    }
    return {
      title: `${sec.name} Stocks List NSE India 2026 — Best ${sec.name} Shares Live | Arthika`,
      desc: `Best ${sec.name} sector stocks on NSE India with live share price, P/E, market cap and dividend yield. Track top ${sec.kw} stocks and compare them in real time.`,
      h1: `${sec.name} Sector Stocks — NSE India`,
      intro: `Top ${sec.kw} stocks listed on the NSE, with live prices, P/E ratios, market caps and dividend yields. Compare the leading ${sec.name} companies in India and open any stock for fundamentals, technicals and an AI read.`,
    };
  };

  for (const sec of SECTORS) {
    const handler = async (req, res) => {
      const list = await universe();
      const items = bySymbols(list, sec.symbols);
      const t = sectorTitle(sec);
      renderListing(res, {
        canonical: `/stocks/sector/${sec.slug}`,
        title: t.title,
        desc: t.desc,
        h1: t.h1,
        crumb: [{ name: 'Home', path: '/' }, { name: 'Sectors', path: '/sectors' }, { name: sec.name, path: `/stocks/sector/${sec.slug}` }],
        intro: t.intro,
        items,
        faq: [
          { q: `Which are the top ${sec.name} stocks in India?`, a: `Leading NSE ${sec.kw} stocks include ${sec.symbols.slice(0, 6).join(', ')} and more. The table above shows their live prices and valuations.` },
          { q: `How do I invest in ${sec.name} sector stocks?`, a: `Research each company’s fundamentals, valuation and growth, then track them live on Arthika. This is educational information, not investment advice.` },
        ],
        ldName: `${sec.name} stocks`,
      });
    };
    app.get(`/stocks/sector/${sec.slug}`, handler);
    if (sec.slug === 'bank') {
      for (const a of ['/banking-stocks', '/bank-stocks', '/best-banking-stocks', '/best-bank-stocks', '/banking-stocks-list']) {
        app.get(a, handler);
      }
    }
    if (sec.slug === 'pharma') {
      for (const a of ['/pharma-stocks', '/best-pharma-stocks', '/top-pharma-stocks', '/nse-pharma-stocks']) {
        app.get(a, handler);
      }
    }
  }

  /* ---- Index pages (/index/:slug) ---- */
  for (const idx of INDICES) {
    const handler = async (req, res) => {
      const list = await universe();
      const items = bySymbols(list, idx.symbols);
      const isBank = idx.slug === 'nifty-bank';
      renderListing(res, {
        canonical: `/index/${idx.slug}`,
        title: isBank
          ? 'Bank Nifty Stocks Today — Live Share Price & Constituents | Arthika'
          : `${idx.name} Stocks List Today — Live Prices, Weightage & Returns | Arthika`,
        desc: isBank
          ? 'Bank Nifty share price constituents live — HDFC Bank, ICICI, SBI and all Nifty Bank stocks with today’s change, P/E and market cap.'
          : `${idx.name} constituents with live share prices, change %, P/E and market cap. Track all ${idx.name} index stocks in real time on Arthika.`,
        h1: isBank ? 'Bank Nifty Stocks — Live List' : `${idx.name} Stocks List — Live`,
        crumb: [{ name: 'Home', path: '/' }, { name: 'Indices', path: '/sectors' }, { name: idx.name, path: `/index/${idx.slug}` }],
        intro: isBank
          ? 'Bank Nifty (Nifty Bank) stocks with live share prices and today’s move. Track every banking index constituent and open any stock for fundamentals and AI insight.'
          : `All ${idx.kw} index stocks with live prices, today’s change, P/E and market cap. Monitor the ${idx.name} constituents in real time and open any stock for deeper analysis.`,
        items,
        faq: [
          { q: `What stocks are in the ${idx.name}?`, a: `The ${idx.name} includes ${idx.symbols.slice(0, 8).join(', ')} among others. The table above lists the constituents with live data.` },
          ...(isBank
            ? [{ q: 'What is Bank Nifty today?', a: 'Bank Nifty tracks the largest NSE banking stocks. This page lists those constituents with live prices; check NIFTYBANK on the exchange for the index level.' }]
            : []),
        ],
        ldName: `${idx.name} constituents`,
      });
    };
    app.get(`/index/${idx.slug}`, handler);
    if (idx.slug === 'nifty-bank') {
      for (const a of ['/bank-nifty', '/nifty-bank', '/banknifty', '/bank-nifty-stocks', '/nifty-bank-stocks']) {
        app.get(a, handler);
      }
    }
  }

  /* ---- Directory hubs (crawl + internal links) ---- */
  app.get(['/screeners', '/stock-screeners'], (req, res) => {
    const cards = THEMES.map((t) =>
      `<li><a href="/${t.slug}">${esc(t.h1)}</a> — ${esc(t.linkText)}</li>`).join('');
    renderDirectory(res, {
      canonical: '/screeners',
      title: 'Stock Screeners India — AI, High Dividend, Value, Large/Mid/Small Cap | Arthika',
      desc: 'All Arthika stock screeners for NSE India: AI stock screener, high dividend, undervalued low-P/E value stocks, large/mid/small cap, most active and penny stocks — live.',
      h1: 'NSE Stock Screeners — Including AI Screener',
      crumb: [{ name: 'Home', path: '/' }, { name: 'Screeners', path: '/screeners' }],
      intro: 'Browse every live stock screen on Arthika — start with the AI stock screener, then filter for dividend, value, large-cap, mid-cap, small-cap, high-volume and penny stocks across the full NSE universe.',
      listHtml: `<p><a href="/ai-stock-screener"><strong>AI Stock Screener →</strong></a></p><ul>${cards}</ul>`,
    });
  });

  app.get(['/sectors', '/indices'], (req, res) => {
    const secCards = SECTORS.map((s) =>
      `<li><a href="/stocks/sector/${s.slug}">${esc(s.name)} sector stocks</a></li>`).join('');
    const idxCards = INDICES.map((i) =>
      `<li><a href="/index/${i.slug}">${esc(i.name)} stocks list</a></li>`).join('');
    renderDirectory(res, {
      canonical: '/sectors',
      title: 'NSE Sectors & Indices — IT, Bank, Pharma, Auto, FMCG Stock Lists | Arthika',
      desc: 'Explore NSE stocks by sector and index — IT, banking, pharma, auto, FMCG, energy, metal, realty, NBFC and infra, plus Nifty 50, Bank Nifty and Nifty IT constituents with live data.',
      h1: 'Stocks by Sector & Index — NSE India',
      crumb: [{ name: 'Home', path: '/' }, { name: 'Sectors', path: '/sectors' }],
      intro: 'Browse NSE stocks grouped by sector and by index. Each page lists the leading constituents with live prices, valuations and dividend yields so you can compare companies within a theme.',
      listHtml: `<h2>By sector</h2><ul>${secCards}</ul><h2>By index</h2><ul>${idxCards}</ul>`,
    });
  });

  /* ---- Discover hub + sub-pages (SSR for crawlers) ---- */
  app.get('/discover', (req, res) => {
    const cards = [
      ['ipo', 'IPO Calendar', '/ipo'],
      ['results', 'Results Calendar', '/results-calendar'],
      ['candlestick', 'Candlestick Scans', '/discover/candlestick'],
      ['ban', 'F&O Ban List', '/fno-ban-list'],
      ['insider', 'Insider Trades', '/discover/insider'],
      ['lotsize', 'F&O Lot Sizes', '/discover/lotsize'],
      ['global', 'Global Markets', '/global-markets'],
      ['commodities', 'Commodities & FX', '/commodity-prices'],
    ].map(([slug, label, href]) => `<li><a href="${href}">${esc(label)}</a></li>`).join('');
    renderDirectory(res, {
      canonical: '/discover',
      title: 'Discover Markets — IPO, Results, Insider Trades, Global & Commodities | Arthika',
      desc: 'Discover Indian stock market tools — IPO calendar, earnings dates, F&O ban list, insider trades, candlestick patterns, global indices and commodity prices.',
      h1: 'Discover — IPO, Results, Insider & Global Markets',
      crumb: [{ name: 'Home', path: '/' }, { name: 'Discover', path: '/discover' }],
      intro: 'Explore IPOs, quarterly results, derivatives ban list, promoter insider activity, candlestick pattern scans, world indices and commodity prices — all with live data on Arthika.',
      listHtml: `<ul>${cards}</ul>`,
    });
  });

  const discoverAlias = {
    ipo: HUBS.find((h) => h.path === '/ipo'),
    results: HUBS.find((h) => h.path === '/results-calendar'),
    ban: HUBS.find((h) => h.path === '/fno-ban-list'),
    global: HUBS.find((h) => h.path === '/global-markets'),
    commodities: HUBS.find((h) => h.path === '/commodity-prices'),
  };
  for (const [slug, hub] of Object.entries(discoverAlias)) {
    if (!hub) continue;
    app.get(`/discover/${slug}`, buildHub(hub));
  }

  app.get('/discover/candlestick', async (req, res) => {
    let rows = [];
    try {
      rows = await stock.getCandlestickPatterns('day');
    } catch (_) {}
    const table = (rows || []).slice(0, 40).map((r) => `<tr>
      <td><a href="/stocks/${esc(String(r.symbol || '').toLowerCase())}">${esc(r.symbol)}</a></td>
      <td>${esc(r.pattern)}</td><td>${esc(r.sentiment)}</td><td>${esc(r.date || '')}</td></tr>`).join('');
    const section = table
      ? `<table><thead><tr><th>Stock</th><th>Pattern</th><th>Sentiment</th><th>Date</th></tr></thead><tbody>${table}</tbody></table>`
      : '<p>Pattern scan data is updating — refresh shortly.</p>';
    const faq = [
      { q: 'What are candlestick pattern scans?', a: 'Candlestick scans flag daily bullish or bearish chart patterns (hammer, engulfing, doji, etc.) across NSE stocks to help technical traders spot setups.' },
    ];
    const jsonLd = [websiteLd(), orgLd(), breadcrumbLd([
      { name: 'Home', path: '/' }, { name: 'Discover', path: '/discover' }, { name: 'Candlestick Scans', path: '/discover/candlestick' },
    ]), faqLd(faq)];
    const bodyHtml = `<h1>Candlestick Pattern Scans — NSE Today</h1>
      <p>Daily bullish and bearish candlestick patterns across NSE stocks — useful for swing and intraday technical analysis alongside the Arthika stock screener.</p>${section}${faqHtml(faq)}`;
    res.type('html').send(injectSEO(readIndex(), {
      title: 'Candlestick Pattern Scanner — Bullish & Bearish NSE Stocks Today | Arthika',
      description: 'Live candlestick pattern scans for NSE stocks — daily bullish and bearish setups for technical traders. Free with Arthika stock screener.',
      canonical: SITE_URL + '/discover/candlestick',
      jsonLd,
      bodyHtml,
    }));
  });

  app.get('/discover/insider', async (req, res) => {
    let rows = [];
    try {
      const d = await stock.getInsiderTrades();
      rows = d.data || [];
    } catch (_) {}
    const table = (rows || []).slice(0, 35).map((r) => `<tr>
      <td>${esc(r.symbol_name)} — ${esc(r.company_name || '')}</td>
      <td>${esc(r.acquirer)}</td><td>${fmt(r.no_of_securities, 0)}</td>
      <td>${esc(r.acquisition_disposal)}</td><td>${esc(r.date || '')}</td></tr>`).join('');
    const section = table
      ? `<table><thead><tr><th>Company</th><th>Acquirer</th><th>Qty</th><th>Type</th><th>Date</th></tr></thead><tbody>${table}</tbody></table>`
      : '<p>Insider trade data is updating.</p>';
    const faq = [
      { q: 'What are insider trades?', a: 'Insider trades are share purchases or sales by promoters, directors and key management disclosed to stock exchanges. They can signal confidence or concern.' },
    ];
    const bodyHtml = `<h1>Insider Trades Today — NSE Promoter Activity</h1>
      <p>Track promoter and insider buying and selling across NSE-listed companies — a smart-money signal to combine with the stock screener and AI insights.</p>${section}${faqHtml(faq)}`;
    res.type('html').send(injectSEO(readIndex(), {
      title: 'Insider Trades Today — NSE Promoter Buying & Selling | Arthika',
      description: 'Live NSE insider and promoter trades — quantities, acquirers and buy/sell type. Track smart money alongside your stock screener.',
      canonical: SITE_URL + '/discover/insider',
      jsonLd: [websiteLd(), orgLd(), breadcrumbLd([
        { name: 'Home', path: '/' }, { name: 'Discover', path: '/discover' }, { name: 'Insider Trades', path: '/discover/insider' },
      ]), faqLd(faq)],
      bodyHtml,
    }));
  });

  app.get(['/discover/lotsize', '/fno-lot-size', '/fo-lot-size'], async (req, res) => {
    let rows = [];
    try {
      rows = await stock.getFnoLotSize();
    } catch (_) {}
    const table = (rows || []).slice(0, 40).map((r) => {
      let lot = '—';
      try { const md = JSON.parse(r.month_data || '{}'); lot = Object.values(md)[0] || '—'; } catch (_) {}
      return `<tr><td>${esc(r.underlying)}</td><td><a href="/stocks/${esc(String(r.symbol || '').toLowerCase())}">${esc(r.symbol)}</a></td>
        <td>${esc(String(lot))}</td><td>₹${fmt(r.last_trade_price)}</td></tr>`;
    }).join('');
    const section = table
      ? `<table><thead><tr><th>Underlying</th><th>Symbol</th><th>Lot Size</th><th>LTP</th></tr></thead><tbody>${table}</tbody></table>`
      : '<p>F&O lot size data is updating.</p>';
    const faq = [
      { q: 'What is F&O lot size?', a: 'Lot size is the minimum number of shares (or units) per futures or options contract on NSE. It changes when exchanges revise contract specifications.' },
    ];
    const bodyHtml = `<h1>F&O Lot Sizes — NSE Derivatives Contract Sizes</h1>
      <p>Current NSE F&O lot sizes for index and stock derivatives — essential for position sizing alongside the F&O ban list and stock screener.</p>${section}${faqHtml(faq)}`;
    res.type('html').send(injectSEO(readIndex(), {
      title: 'F&O Lot Size List NSE Today — Derivatives Contract Sizes | Arthika',
      description: 'NSE F&O lot sizes for stock and index derivatives — current contract sizes with live underlying prices.',
      canonical: SITE_URL + '/discover/lotsize',
      jsonLd: [websiteLd(), orgLd(), breadcrumbLd([
        { name: 'Home', path: '/' }, { name: 'Discover', path: '/discover' }, { name: 'F&O Lot Sizes', path: '/discover/lotsize' },
      ]), faqLd(faq)],
      bodyHtml,
    }));
  });

  /* ---- App download / install landing page ---- */
  app.get(['/app', '/download', '/android-app', '/mobile-app'], (req, res) => {
    const features = [
      ['Smart stock screener', 'Screen NSE stocks by value, momentum, dividend yield and market cap — find undervalued and high-growth shares fast.'],
      ['Live NSE markets', 'Live NIFTY 50 & Bank NIFTY, top gainers & losers, market breadth and sector performance, updated in real time.'],
      ['Deep stock view', 'Live price, 52-week range, P/E, dividend yield, 1W–5Y returns, technical indicators, moving averages and candlestick patterns.'],
      ['AI stock insights', 'Plain-English AI read on every stock — strengths, risks and what to watch for faster decisions.'],
      ['Discover', 'IPO calendar, results calendar, F&O ban list & lot sizes, insider activity, global markets, commodities and FX.'],
      ['Watchlist & search', 'Build a personal watchlist and search across all NSE stocks in a clean, dark, distraction-free design.'],
    ];
    const featureHtml = features.map(([t, d]) =>
      `<h3>${esc(t)}</h3><p>${esc(d)}</p>`).join('');
    const faq = [
      { q: 'Is the Arthika app free to download?', a: 'Yes. Arthika is free to download on Google Play and includes a free NSE stock screener, live markets, AI insights and more. An optional one-time Pro unlock removes ads and unlocks full AI and unlimited recommendations.' },
      { q: 'Which devices does Arthika support?', a: 'Arthika is available for Android phones and tablets on the Google Play Store. Install it on any Android device running a recent Android version.' },
      { q: 'Does the Arthika app give live NSE prices?', a: 'Yes. Arthika shows live NSE share prices, NIFTY 50 and Bank NIFTY, top gainers and losers and sector performance, sourced from live market feeds (may be delayed).' },
      { q: 'Is Arthika investment advice?', a: 'No. Arthika is for information and education only and is not SEBI-registered investment advice. Markets carry risk; always do your own research.' },
    ];
    const ctaHtml = `<p class="app-cta"><a class="play-btn" href="${PLAY_URL}" rel="nofollow" target="_blank">▶ Get it on Google Play — Free Download</a></p>`;
    const bodyHtml =
      `<h1>Download Arthika — NSE Stock Screener App for Android</h1>` +
      `<p>Arthika is a free Android app to track the Indian stock market like a pro: a powerful NSE stock screener, live share prices, top gainers &amp; losers, technical indicators and AI-powered insights on every stock — fast, clean and free.</p>` +
      ctaHtml +
      `<h2>What you get in the Arthika app</h2>${featureHtml}` +
      ctaHtml +
      faqHtml(faq);
    const jsonLd = [
      websiteLd(),
      orgLd(),
      appLd(),
      breadcrumbLd([{ name: 'Home', path: '/' }, { name: 'Android App', path: '/app' }]),
      faqLd(faq),
    ];
    res.type('html').send(injectSEO(readIndex(), {
      title: 'Download Arthika App — Free NSE Stock Screener for Android | Arthika',
      description: 'Download the free Arthika Android app: NSE stock screener, live share prices, top gainers & losers, technical indicators, IPO & results calendar and AI stock insights. Get it on Google Play.',
      canonical: SITE_URL + '/app',
      jsonLd,
      bodyHtml,
    }));
  });

  const brandBySymbol = new Map(SHARE_PRICE_BRANDS.map((b) => [b.symbol, b]));

  const stockPage = async (req, res, forcedSym) => {
    const raw = forcedSym || req.params.symbol;
    const sym = stock.sym(raw);
    try {
      const [overview, returns] = await Promise.all([
        stock.getStockOverview(sym),
        stock.getReturns(sym).catch(() => ({ stock_return: {} })),
      ]);
      const brand = brandBySymbol.get(sym);
      const name = overview.company_name || sym;
      const f = stockFacts(overview.quote, returns.stock_return || {});
      const lower = sym.toLowerCase();
      const canonical = `${SITE_URL}/stocks/${lower}`;
      const display = brand ? brand.brand : name;
      const title = `${display} Share Price Today — NSE:${sym} Live Stock Price | Arthika`;
      const opening = stockOpening(display, sym, f);
      const desc = `${opening}${brand?.note ? ` ${brand.note}.` : ''} See the chart, key figures and similar companies.`;

      const faqs = [
        ...(f.price ? [{ q: `What is ${display} share price today?`, a: `${display} (NSE: ${sym}) is at ${f.price}${f.move ? `, ${f.move} today` : ''}. Prices on this page can be a few minutes behind the exchange.` }] : []),
        ...(brand?.faqExtra || []),
        ...(f.year ? [{ q: `What is the 52-week high and low of ${display}?`, a: `Over the past 52 weeks ${display} has traded between ${f.year[0]} and ${f.year[1]}.` }] : []),
        ...(f.pe ? [{ q: `What is the P/E ratio of ${display}?`, a: `${display} has a P/E of ${f.pe}: investors pay about ₹${f.pe} for every ₹1 of yearly profit.` }] : []),
        ...(f.dividend ? [{ q: `Does ${display} pay a dividend?`, a: `Yes. The dividend yield is ${f.dividend} at the current price.` }] : []),
        ...(f.returns.length ? [{ q: `How has ${display} performed recently?`, a: `${display} is ${joinAnd(f.returns.map(([k, v]) => `${v} over ${k}`))}.` }] : []),
      ];

      const jsonLd = [
        websiteLd(),
        breadcrumbLd([
          { name: 'Home', path: '/' },
          { name: 'Stocks', path: '/stocks' },
          { name: display, path: `/stocks/${lower}` },
        ]),
        faqs.length ? faqLd(faqs) : null,
        {
          '@context': 'https://schema.org',
          '@type': 'Corporation',
          name: brand ? `${brand.brand} (${name})` : name,
          alternateName: brand?.slugs?.map((s) => s.replace(/-/g, ' ')) || undefined,
          tickerSymbol: `NSE:${sym}`,
          url: canonical,
        },
      ];

      const rows = [
        ['Last price', f.price], ['Change today', f.move], ['Open / high / low', f.range],
        ['52-week low / high', f.year && f.year.join(' / ')], ['Market cap', f.mcap], ['P/E ratio', f.pe],
        ['Dividend yield', f.dividend], ...f.returns.map(([k, v]) => [`${k} change`, v]),
      ].filter(([, v]) => v);
      const bodyHtml = `
        <h1>${esc(display)} Share Price Today <small>(NSE: ${esc(sym)})</small></h1>
        <p>${esc(opening)}${brand?.note ? ` ${esc(brand.note)}.` : ''}</p>
        ${rows.length ? `<h2>${esc(display)} key figures</h2>
        <table><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</tbody></table>` : ''}
        <p>This page is for information only. It is not investment advice.</p>
        ${faqs.length ? faqHtml(faqs) : ''}
      `;

      res.type('html').send(injectSEO(readIndex(), { title, description: desc, canonical, jsonLd, bodyHtml, noindex: !f.price }));
    } catch (e) {
      res.redirect('/stocks');
    }
  };

  for (const entry of SHARE_PRICE_BRANDS) {
    app.get(sharePricePaths(entry), (req, res) => stockPage(req, res, entry.symbol));
  }
  // Extra Zomato path people type with /stocks/ prefix
  app.get('/stocks/zomato-share-price', (req, res) => stockPage(req, res, 'ETERNAL'));
  app.get('/stocks/:symbol', (req, res) => stockPage(req, res));
}

/** Canonical addresses only. Alternative spellings still work, but point Google at the main page. */
function hubPaths() {
  const urls = [
    ...HUBS.map((h) => h.canonical),
    '/app', '/learn/', '/pricing/', '/screeners', '/sectors', '/discover',
    ...THEMES.map((t) => `/${t.slug}`),
    ...SECTORS.map((s) => `/stocks/sector/${s.slug}`),
    ...INDICES.map((i) => `/index/${i.slug}`),
    ...SHARE_PRICE_BRANDS.map((b) => `/stocks/${String(b.symbol).toLowerCase()}`),
  ];
  try {
    require('./news').getNewsTopics().forEach((t) => urls.push(`/news/topic/${t.slug}`));
  } catch (_) {}
  return [...new Set(urls)];
}

async function buildSitemapUrlList() {
  const urls = hubPaths();
  try {
    const list = await universe();
    list.forEach((s) => urls.push(`/stocks/${encodeURIComponent(String(s.symbol).toLowerCase())}`));
  } catch (_) {}
  const HIGH = new Set(['/', '/ai-stock-screener', '/stock-screener', '/news', '/global-markets', '/commodity-prices', '/pricing/']);
  return { paths: [...new Set(urls)], high: HIGH };
}

async function buildSitemap() {
  const base = SITE_URL;
  const { paths, high } = await buildSitemapUrlList();
  const hubCanon = new Set(HUBS.map((h) => h.canonical));
  const urls = paths.map((p) => {
    const loc = p.startsWith('http') ? p : base + p;
    let pri = '0.6';
    if (p === '/') pri = '1.0';
    else if (high.has(p)) pri = '0.95';
    else if (hubCanon.has(p)) pri = '0.85';
    else if (p.startsWith('/news/topic/')) pri = '0.85';
    else if (p.startsWith('/stocks/') && !p.includes('/sector/')) pri = '0.55';
    else if (p.startsWith('/discover/')) pri = '0.75';
    else pri = '0.7';
    return { loc, pri };
  });

  const items = urls.map((u) =>
    `  <url><loc>${esc(u.loc)}</loc><changefreq>daily</changefreq><priority>${u.pri}</priority></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>`;
}

function robotsTxt() {
  return `User-agent: *
Allow: /

User-agent: Googlebot
Allow: /

User-agent: Googlebot-Image
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
`;
}

module.exports = {
  registerSEOPages,
  robotsTxt,
  buildSitemap,
  buildSitemapUrlList,
  hubPaths,
  SHARE_PRICE_BRANDS,
  sharePricePaths,
  stockFacts,
  stockOpening,
};
