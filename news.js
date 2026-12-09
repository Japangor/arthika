/**
 * Finance / markets news aggregator for Arthika.
 *
 * Pulls free public RSS feeds (Indian + global finance publishers and
 * Google News topic queries) and returns a clean, de-duplicated,
 * date-sorted list. Optional topic tags power /news/topic/* SEO pages.
 * No API keys. Results are cached in-memory for a few minutes.
 */
const axios = require('axios');

const FEEDS = [
  /* ---- Indian markets ---- */
  { source: 'Moneycontrol', url: 'https://www.moneycontrol.com/rss/marketreports.xml', tags: ['india', 'markets', 'nse'] },
  { source: 'Moneycontrol', url: 'https://www.moneycontrol.com/rss/business.xml', tags: ['india', 'business'] },
  { source: 'Moneycontrol', url: 'https://www.moneycontrol.com/rss/latestnews.xml', tags: ['india', 'markets'] },
  { source: 'Economic Times', url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms', tags: ['india', 'markets', 'nse'] },
  { source: 'Economic Times', url: 'https://economictimes.indiatimes.com/markets/stocks/rssfeeds/2146842.cms', tags: ['india', 'stocks', 'nse'] },
  { source: 'Economic Times', url: 'https://economictimes.indiatimes.com/industry/banking/finance/rssfeeds/13352306.cms', tags: ['india', 'banking', 'finance'] },
  { source: 'Livemint', url: 'https://www.livemint.com/rss/markets', tags: ['india', 'markets'] },
  { source: 'Livemint', url: 'https://www.livemint.com/rss/money', tags: ['india', 'personal-finance'] },
  { source: 'Business Standard', url: 'https://www.business-standard.com/rss/markets-106.rss', tags: ['india', 'markets'] },
  { source: 'Business Standard', url: 'https://www.business-standard.com/rss/finance-103.rss', tags: ['india', 'finance'] },
  { source: 'Hindu Business Line', url: 'https://www.thehindubusinessline.com/markets/feeder/default.rss', tags: ['india', 'markets'] },
  { source: 'Financial Express', url: 'https://www.financialexpress.com/market/feed/', tags: ['india', 'markets'] },
  { source: 'NDTV Profit', url: 'https://feeds.feedburner.com/ndtvprofit-latest', tags: ['india', 'markets'] },
  { source: 'CNBC TV18', url: 'https://www.cnbctv18.com/commonfeeds/v1/cne/rss/market.xml', tags: ['india', 'markets', 'nse'] },

  /* ---- Global finance ---- */
  { source: 'Reuters Business', url: 'https://www.reutersagency.com/feed/?taxonomy=best-topics&post_type=best&best-topics=business-finance', tags: ['global', 'markets'] },
  { source: 'CNBC', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664', tags: ['global', 'markets', 'wall-street'] },
  { source: 'CNBC World', url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362', tags: ['global', 'markets'] },
  { source: 'BBC Business', url: 'https://feeds.bbci.co.uk/news/business/rss.xml', tags: ['global', 'business'] },
  { source: 'MarketWatch', url: 'https://feeds.marketwatch.com/marketwatch/topstories/', tags: ['global', 'wall-street', 'markets'] },
  { source: 'Yahoo Finance', url: 'https://finance.yahoo.com/news/rssindex', tags: ['global', 'markets'] },
  { source: 'Investing.com', url: 'https://www.investing.com/rss/news.rss', tags: ['global', 'markets', 'commodities'] },
  { source: 'FT Markets', url: 'https://www.ft.com/rss/home/uk', tags: ['global', 'markets'] },

  /* ---- Google News topic queries (India + global) ---- */
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:2d+(nifty+OR+sensex+OR+%22stock+market%22+India)&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['india', 'nse', 'markets'],
  },
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:3d+(IPO+OR+%22quarterly+results%22+OR+earnings)+India+stock&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['india', 'ipo', 'earnings'],
  },
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:3d+(gold+OR+crude+OR+commodity+OR+%22crude+oil%22)+price&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['commodities', 'gold', 'crude'],
  },
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:3d+(global+markets+OR+wall+street+OR+nasdaq+OR+dow+jones)&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['global', 'wall-street'],
  },
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:7d+(%22AI+stock%22+OR+%22stock+screener%22+OR+fintech)+investing&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['fintech', 'ai'],
  },
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:3d+(FII+OR+DII+OR+%22F%26O%22+OR+derivatives)+NSE&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['india', 'fii', 'derivatives'],
  },
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:3d+(RBI+OR+%22repo+rate%22+OR+inflation+OR+CPI)+India&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['india', 'rbi', 'macro'],
  },
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:3d+(mutual+fund+OR+SIP+OR+NFO)+India&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['india', 'mutual-funds', 'personal-finance'],
  },
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:3d+(banking+OR+Nifty+Bank+OR+HDFC+OR+SBI)+stock+India&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['india', 'banking'],
  },
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:3d+(Federal+Reserve+OR+ECB+OR+%22interest+rates%22+OR+treasury)+markets&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['global', 'macro', 'rates'],
  },
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:3d+(rupee+OR+USDINR+OR+%22forex+reserves%22)+India&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['india', 'forex', 'rupee'],
  },
  {
    source: 'Google News',
    url: 'https://news.google.com/rss/search?q=when:3d+(crypto+OR+bitcoin+OR+ethereum)+market&hl=en-IN&gl=IN&ceid=IN:en',
    tags: ['crypto', 'global'],
  },
];

/** SEO topic landing pages — each maps to one or more feed tags. */
const NEWS_TOPICS = [
  {
    slug: 'indian-stock-market',
    aliases: ['nse-news', 'sensex-nifty-news'],
    tags: ['india', 'nse', 'markets', 'stocks'],
    linkText: 'Indian Stock Market News',
    title: 'Indian Stock Market News Today — Nifty, Sensex, NSE Headlines | Arthika',
    desc: 'Latest Indian stock market news — Nifty, Sensex, NSE movers, FII flows and market reports aggregated from Moneycontrol, ET, Livemint and more.',
    h1: 'Indian Stock Market News Today',
    intro: 'Live aggregation of Indian equity headlines — Nifty, Sensex, sector moves and NSE market reports from leading Indian finance publishers.',
  },
  {
    slug: 'ipo-earnings',
    aliases: ['ipo-news', 'earnings-news'],
    tags: ['ipo', 'earnings'],
    linkText: 'IPO & Earnings News',
    title: 'IPO & Quarterly Results News India — Upcoming IPOs & Earnings | Arthika',
    desc: 'Latest IPO news and quarterly results headlines for Indian stocks. Track listings, earnings surprises and corporate updates.',
    h1: 'IPO & Earnings News India',
    intro: 'Headlines on Indian IPOs, listings and quarterly earnings — useful context alongside Arthika’s IPO calendar and results screens.',
  },
  {
    slug: 'global-markets',
    aliases: ['wall-street-news', 'world-markets-news'],
    tags: ['global', 'wall-street'],
    linkText: 'Global Markets News',
    title: 'Global Markets & Wall Street News Today — Nasdaq, Dow, World Markets | Arthika',
    desc: 'Global markets and Wall Street headlines — Nasdaq, Dow, Europe and Asia — for Indian investors tracking overnight cues.',
    h1: 'Global Markets & Wall Street News',
    intro: 'Overnight and global market headlines that often set the tone for the next NSE session — Wall Street, Europe and Asia.',
  },
  {
    slug: 'commodities-gold-crude',
    aliases: ['gold-price-news', 'crude-oil-news'],
    tags: ['commodities', 'gold', 'crude'],
    linkText: 'Gold, Crude & Commodities',
    title: 'Gold, Crude Oil & Commodity Price News India | Arthika',
    desc: 'Gold, silver, crude oil and commodity price news for Indian investors and traders. Track energy and metal headlines that move NSE sectors.',
    h1: 'Gold, Crude & Commodity News',
    intro: 'Commodity headlines on gold, crude and related metals — input-cost and safe-haven cues for Indian equities and FX.',
  },
  {
    slug: 'banking-finance',
    aliases: ['bank-nifty-news', 'banking-stocks-news'],
    tags: ['banking', 'finance'],
    linkText: 'Banking & Finance News',
    title: 'Banking & Finance News India — Bank Nifty, RBI, NBFC | Arthika',
    desc: 'Banking and finance sector news for India — Bank Nifty, private banks, PSU banks, NBFCs and financial services headlines.',
    h1: 'Banking & Finance News India',
    intro: 'Sector headlines for Indian banks and financials — useful alongside Arthika’s banking sector stock screens.',
  },
  {
    slug: 'rbi-macro',
    aliases: ['rbi-news', 'inflation-india'],
    tags: ['rbi', 'macro', 'rates'],
    linkText: 'RBI & Macro News',
    title: 'RBI, Repo Rate & Inflation News India — Macro Markets | Arthika',
    desc: 'RBI policy, repo rate, inflation and macro headlines that influence Indian bond yields, banks and the broader equity market.',
    h1: 'RBI & Macro News India',
    intro: 'Macro and central-bank headlines — RBI decisions, inflation prints and rate expectations that shape market risk appetite.',
  },
  {
    slug: 'mutual-funds-sip',
    aliases: ['sip-news', 'mutual-fund-news'],
    tags: ['mutual-funds', 'personal-finance'],
    linkText: 'Mutual Funds & SIP',
    title: 'Mutual Fund & SIP News India — NFO, Flows & Investing | Arthika',
    desc: 'Mutual fund, SIP and NFO news for Indian retail investors. Personal finance headlines alongside equity market context.',
    h1: 'Mutual Fund & SIP News',
    intro: 'Retail investing headlines on SIPs, mutual funds and NFOs — paired with Arthika’s free NSE screener for stock research.',
  },
  {
    slug: 'fii-dii-derivatives',
    aliases: ['fii-dii-news', 'fno-news'],
    tags: ['fii', 'derivatives'],
    linkText: 'FII / DII & F&O',
    title: 'FII DII & F&O News India — Foreign Flows & Derivatives | Arthika',
    desc: 'FII/DII flow and F&O derivatives news for NSE India. Track institutional positioning and ban-list related headlines.',
    h1: 'FII, DII & F&O News',
    intro: 'Institutional flow and derivatives headlines — FII/DII activity and F&O cues that often move index volatility.',
  },
  {
    slug: 'forex-rupee',
    aliases: ['usd-inr-news', 'rupee-news'],
    tags: ['forex', 'rupee'],
    linkText: 'Rupee & Forex',
    title: 'USD/INR & Rupee News — Forex Reserves & Currency Markets | Arthika',
    desc: 'Indian rupee, USD/INR and forex reserves news. Currency headlines that affect importers, IT exporters and FPIs.',
    h1: 'Rupee & Forex News',
    intro: 'Currency and forex headlines focused on USD/INR and India’s external accounts — relevant for exporters and importers on NSE.',
  },
  {
    slug: 'fintech-ai-investing',
    aliases: ['fintech-news', 'ai-investing-news'],
    tags: ['fintech', 'ai'],
    linkText: 'Fintech & AI Investing',
    title: 'Fintech & AI Investing News — Stock Screeners, AI Stocks | Arthika',
    desc: 'Fintech and AI investing headlines — stock screeners, AI stocks and digital finance news for modern retail investors.',
    h1: 'Fintech & AI Investing News',
    intro: 'Headlines on fintech, AI stocks and modern investing tools — the same themes Arthika’s AI screener is built around.',
  },
];

const CACHE_TTL_MS = 10 * 60 * 1000;
let _cache = { at: 0, items: [] };

function decodeEntities(s = '') {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();
}

function stripHtml(s = '') {
  let t = decodeEntities(String(s).replace(/<[^>]*>/g, ' '));
  if (/<|https?:\/\//i.test(t)) {
    t = t.replace(/<[^>]*/g, ' ').replace(/https?:\/\/\S+/g, ' ');
  }
  return t.replace(/\s+/g, ' ').replace(/\s*>+\s*/g, ' ').trim();
}

function cleanTitle(title = '') {
  let t = stripHtml(title).replace(/^-\s+/, '').trim();
  if (!t || t.length < 12) return '';
  if (/^-\s/.test(title)) return '';
  return t;
}

function pick(block, tag) {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
  return m ? m[1] : '';
}

function extractImage(block) {
  const enc = block.match(/<enclosure[^>]*url=["']([^"']+)["'][^>]*type=["']image/i);
  if (enc) return enc[1];
  const media = block.match(/<media:(?:content|thumbnail)[^>]*url=["']([^"']+)["']/i);
  if (media) return media[1];
  const img = block.match(/<img[^>]*src=["']([^"']+)["']/i);
  if (img) return img[1];
  return '';
}

function parseRss(xml, source, tags = []) {
  const items = [];
  const blocks = xml.match(/<item[\s\S]*?<\/item>/gi) || [];
  for (const b of blocks) {
    const title = cleanTitle(pick(b, 'title'));
    let link = decodeEntities(pick(b, 'link')).trim();
    if (!link) {
      const guid = pick(b, 'guid');
      if (/^https?:\/\//i.test(guid)) link = decodeEntities(guid).trim();
    }
    if (!title || !link) continue;
    const desc = stripHtml(pick(b, 'description') || pick(b, 'content:encoded'));
    const pub = decodeEntities(pick(b, 'pubDate') || pick(b, 'dc:date')).trim();
    const ts = pub ? Date.parse(pub) : NaN;
    items.push({
      title,
      link,
      source,
      excerpt: desc.slice(0, 240),
      image: extractImage(b),
      pubDate: pub,
      ts: Number.isNaN(ts) ? 0 : ts,
      tags: [...tags],
    });
  }
  return items;
}

async function fetchFeed(feed) {
  try {
    const res = await axios.get(feed.url, {
      timeout: 9000,
      responseType: 'text',
      headers: { 'User-Agent': 'ArthikaNewsBot/1.0 (+https://arthika.rail24.in)' },
      validateStatus: (s) => s >= 200 && s < 400,
    });
    return parseRss(String(res.data), feed.source, feed.tags || []);
  } catch (_) {
    return [];
  }
}

function filterByTag(items, tag) {
  if (!tag) return items;
  const t = String(tag).toLowerCase();
  return items.filter((it) => (it.tags || []).some((x) => String(x).toLowerCase() === t));
}

function filterByTags(items, tags) {
  if (!tags || !tags.length) return items;
  const set = new Set(tags.map((t) => String(t).toLowerCase()));
  return items.filter((it) => (it.tags || []).some((x) => set.has(String(x).toLowerCase())));
}

async function refreshCache() {
  if (Date.now() - _cache.at < CACHE_TTL_MS && _cache.items.length) {
    return _cache.items;
  }
  const all = (await Promise.all(FEEDS.map(fetchFeed))).flat();
  const seen = new Set();
  const out = [];
  for (const it of all) {
    const key = it.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 80);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(it);
  }
  out.sort((a, b) => b.ts - a.ts);
  if (out.length) _cache = { at: Date.now(), items: out };
  return out;
}

/** Aggregated, de-duplicated, date-sorted finance headlines. Optional tag filter. */
async function getNews(limit = 40, tag = null) {
  const items = await refreshCache();
  const filtered = filterByTag(items, tag);
  return filtered.slice(0, limit);
}

/** Topic page helper — match any of the topic's tags. */
async function getNewsByTags(tags, limit = 40) {
  const items = await refreshCache();
  return filterByTags(items, tags).slice(0, limit);
}

function getNewsTopics() {
  return NEWS_TOPICS;
}

module.exports = { getNews, getNewsByTags, getNewsTopics, NEWS_TOPICS, FEEDS };
