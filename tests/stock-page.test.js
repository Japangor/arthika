const test = require('node:test');
const assert = require('node:assert/strict');
const { stockFacts, stockOpening, hubPaths } = require('../seoPages');

test('the opening gives the price and only the figures we have', () => {
  const full = stockFacts({ ltp: 2474.9, change_percent: -1, market_cap: 894391, pe: 14.57, dividend_yield: 1.9 }, { return_1y: -25.43 });
  assert.equal(stockOpening('TCS', 'TCS', full), 'TCS share price is ₹2,474.9, down 1% today (NSE: TCS). It has a market cap of ₹8,94,391 crore, a P/E of 14.57 and a dividend yield of 1.9%. The share is down 25.43% over one year.');
  assert.equal(stockOpening('X', 'X', stockFacts({ ltp: 10, change_percent: 0, pe: 0, market_cap: null }, {})), 'X share price is ₹10, unchanged today (NSE: X).');
});

test('missing data never shows as a dash, a zero or a buy signal', () => {
  for (const q of [undefined, {}, { ltp: null }, { ltp: 5 }, { ltp: '—', pe: 'NaN' }]) {
    assert.doesNotMatch(stockOpening('X', 'X', stockFacts(q, {})), /—|NaN|undefined|₹0|signal/i);
  }
});

test('the sitemap list has no duplicate spellings', () => {
  const paths = hubPaths();
  assert.equal(new Set(paths).size, paths.length);
  for (const alias of ['/ipo-calendar', '/bank-nifty', '/zomato-share-price', '/pricing']) assert.ok(!paths.includes(alias), alias);
});
