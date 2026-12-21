// Against a local production build: npm start -- --hostname 127.0.0.1 --port 3217
// Then run: node --test tests/findability.http.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const origin = 'https://the-elder.vercel.app';
const local = 'http://127.0.0.1:3217';
const image = `${origin}/og-image.png`;
const bots = ['Twitterbot/1.0', 'facebookexternalhit/1.1'];
const publicPages = ['/', '/about', '/membership', '/tradition-bearers', '/fire-meditation'];

const get = (path, userAgent = bots[0]) => fetch(`${local}${path}`, {
  headers: { 'user-agent': userAgent },
  redirect: 'manual',
});

function pageHead(html) {
  const head = html.split('</head>')[0];
  assert.ok(head.startsWith('<!DOCTYPE html><html') || head.startsWith('<!DOCTYPE html>\n<html'));
  return head;
}

const tag = (head, key, value) => head.match(new RegExp(`<meta ${key}="${value}" content="([^"]*)"`))?.[1];

test('signed-out crawlers see per-page metadata in the initial HTML head', async () => {
  for (const bot of bots) {
    const titles = new Set();
    const descriptions = new Set();
    for (const path of publicPages) {
      const response = await get(`${path}?ref=fixture`, bot);
      assert.equal(response.status, 200, `${bot}: ${path}`);
      const head = pageHead(await response.text());
      const canonical = `${origin}${path}`;
      assert.ok(head.includes(`<link rel="canonical" href="${canonical}"`));
      const title = head.match(/<title>([^<]+)<\/title>/)?.[1];
      const description = tag(head, 'name', 'description');
      assert.ok(title && description, path);
      titles.add(title);
      descriptions.add(description);
      assert.equal(tag(head, 'name', 'robots'), 'index, follow');
      assert.equal(tag(head, 'property', 'og:url'), canonical);
      assert.equal(tag(head, 'property', 'og:title'), title);
      assert.equal(tag(head, 'property', 'og:description'), description);
      assert.equal(tag(head, 'property', 'og:image'), image);
      assert.equal(tag(head, 'name', 'twitter:image'), image);
    }
    assert.equal(titles.size, publicPages.length);
    assert.equal(descriptions.size, publicPages.length);
  }
});

test('robots and sitemap advertise only approved public pages', async () => {
  const robots = await get('/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get('content-type'), /^text\/plain/);
  assert.match(await robots.text(), /^Sitemap: https:\/\/the-elder\.vercel\.app\/sitemap\.xml$/m);
  const sitemap = await get('/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.headers.get('content-type'), /\/xml/);
  const xml = await sitemap.text();
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.deepEqual([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]), publicPages.map((path) => `${origin}${path}`));
});

test('account screens and unlisted share pages ask crawlers not to index', async () => {
  for (const route of ['/journal', '/tree', '/mappings', '/letters', '/letters/stopped', '/altar/record', '/share/crawl-fixture']) {
    const response = await get(route);
    assert.equal(response.status, 200, route);
    const head = pageHead(await response.text());
    assert.match(tag(head, 'name', 'robots'), /^noindex\b/, route);
    assert.doesNotMatch(head, /rel="canonical"/, route);
  }
});

test('art is served byte for byte as a public PNG and crisis help stays reachable', async () => {
  const artwork = await get('/og-image.png');
  assert.equal(artwork.status, 200);
  assert.equal(artwork.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await artwork.arrayBuffer()), await readFile(new URL('../public/og-image.png', import.meta.url)));
  const help = await get('/crisis-help.html');
  assert.equal(help.status, 200);
  assert.match(await help.text(), /<h1>Get crisis help<\/h1>/);
});
