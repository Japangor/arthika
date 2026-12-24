/**
 * IndexNow for arthika.rail24.in (Bing, Yandex and others; Google reads the sitemap instead).
 * Sends the main pages, whose market data changes daily. Works without the live stock API.
 */
const SITE_URL = (process.env.SITE_URL || 'https://arthika.rail24.in').replace(/\/$/, '');
const INDEXNOW_KEY = process.env.ARTHIKA_INDEXNOW_KEY || 'b2c3d4e5f60718293a4b5c6d7e8f90a1';
const HOST = SITE_URL.replace(/^https?:\/\//, '');
const { hubPaths } = require('./seoPages');

async function postJson(url, body) {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  });
  return { ok: resp.ok, status: resp.status };
}

async function submitIndexNow(extraPaths = []) {
  const paths = [...new Set([...hubPaths(), ...extraPaths])];
  const urlList = paths.map((p) => (p.startsWith('http') ? p : `${SITE_URL}${p}`));
  const results = {};

  try {
    results.indexnow = await postJson('https://api.indexnow.org/indexnow', {
      host: HOST,
      key: INDEXNOW_KEY,
      keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
      urlList,
    });
  } catch (e) {
    results.indexnow = { ok: false, error: e.message };
  }

  return { submitted: urlList.length, host: HOST, results };
}

module.exports = { submitIndexNow, INDEXNOW_KEY };
