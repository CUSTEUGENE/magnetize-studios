// Builds public/index.html from src/. Run: node scripts/build.mjs
import {readFileSync as rd, writeFileSync as wr, mkdirSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const r = p => rd(join(root, p), 'utf8');
const ICONS = {
"chat": "<path d=\"M7.9 20A9 9 0 1 0 4 16.1L2 22Z\"/>",
"star": "<path d=\"M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z\"/>",
"repeat": "<path d=\"m17 2 4 4-4 4\"/><path d=\"M3 11v-1a4 4 0 0 1 4-4h14\"/><path d=\"m7 22-4-4 4-4\"/><path d=\"M21 13v1a4 4 0 0 1-4 4H3\"/>",
"gift": "<rect x=\"3\" y=\"8\" width=\"18\" height=\"4\" rx=\"1\"/><path d=\"M12 8v13\"/><path d=\"M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7\"/><path d=\"M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5\"/>",
"volume": "<path d=\"M11 5 6 9H2v6h4l5 4V5z\"/><path d=\"M15.5 8.5a5 5 0 0 1 0 7\"/><path d=\"M19 5a10 10 0 0 1 0 14\"/>",
"send": "<path d=\"M22 2 11 13\"/><path d=\"M22 2 15 22l-4-9-9-4 20-7z\"/>",
"truck": "<path d=\"M1 4h14v12H1zM15 9h4l4 4v3h-8\"/><circle cx=\"5.5\" cy=\"18.5\" r=\"2\"/><circle cx=\"18.5\" cy=\"18.5\" r=\"2\"/>",
"clock": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/>",
"chart": "<path d=\"M3 3v18h18\"/><path d=\"M7 15v2M11 11v6M15 7v10M19 12v5\"/>",
"user": "<circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21a8 8 0 0 1 16 0\"/>",
"menu": "<path d=\"M3 6h18M3 12h18M3 18h18\"/>",
"mail": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"m3 7 9 6 9-6\"/>",

"phone": "<rect x=\"7\" y=\"2\" width=\"10\" height=\"20\" rx=\"2\"/><path d=\"M11 18h2\"/>",
"printer": "<path d=\"M6 9V3h12v6\"/><rect x=\"3\" y=\"9\" width=\"18\" height=\"8\" rx=\"2\"/><path d=\"M7 14h10v7H7z\"/>",
"db": "<ellipse cx=\"12\" cy=\"5\" rx=\"8\" ry=\"3\"/><path d=\"M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5\"/><path d=\"M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3\"/>",
"cal": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"17\" rx=\"2\"/><path d=\"M16 2v4M8 2v4M3 10h18\"/>",
"hq": "<path d=\"M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6\"/>",
"camera": "<path d=\"M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z\"/><circle cx=\"12\" cy=\"13\" r=\"4\"/>",
"spark": "<path d=\"M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z\"/><path d=\"M19 3v4M17 5h4\"/>",
"cart": "<path d=\"M3 4h2l2.5 11h11L21 7H6\"/><circle cx=\"9\" cy=\"20\" r=\"1.5\"/><circle cx=\"18\" cy=\"20\" r=\"1.5\"/>",
"check": "<path d=\"M5 12l5 5L20 7\"/>",
"left": "<path d=\"M15 18l-6-6 6-6\"/>",
"right": "<path d=\"M9 18l6-6-6-6\"/>",
"plus": "<path d=\"M12 5v14M5 12h14\"/>",
"minus": "<path d=\"M5 12h14\"/>",
"rotate": "<path d=\"M21 12a9 9 0 1 1-2.6-6.4L21 8\"/><path d=\"M21 3v5h-5\"/>",
"trash": "<path d=\"M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14\"/>",
"download": "<path d=\"M12 3v12M7 10l5 5 5-5M5 21h14\"/>",
"qr": "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><path d=\"M14 14h3v3h-3zM18 18h3v3h-3z\"/>",
"lock": "<rect x=\"4\" y=\"11\" width=\"16\" height=\"10\" rx=\"2\"/><path d=\"M8 11V7a4 4 0 0 1 8 0v4\"/>",
"palette": "<path d=\"M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.6 0-1.4-1.2-1.6-1.2-2.9 0-.9.7-1.5 1.7-1.5H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z\"/><circle cx=\"7.5\" cy=\"11\" r=\"1\"/><circle cx=\"10\" cy=\"7\" r=\"1\"/><circle cx=\"15\" cy=\"7.5\" r=\"1\"/>",
"type": "<path d=\"M4 7V4h16v3M9 20h6M12 4v16\"/>",
"smile": "<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01\"/>",
"pen": "<path d=\"M12 20h9\"/><path d=\"M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z\"/>",
"upload": "<path d=\"M12 21V9M7 14l5-5 5 5M5 3h14\"/>",
"layout": "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M3 15h18\"/>",
"image": "<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/><path d=\"M21 15l-5-5L5 21\"/>",
"tag": "<path d=\"M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z\"/><circle cx=\"7.5\" cy=\"7.5\" r=\"1.5\"/>",
"money": "<rect x=\"2\" y=\"6\" width=\"20\" height=\"12\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M6 12h.01M18 12h.01\"/>",
"tv": "<rect x=\"2\" y=\"4\" width=\"20\" height=\"13\" rx=\"2\"/><path d=\"M8 21h8M12 17v4\"/>",
"zoom": "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.3-4.3M11 8v6M8 11h6\"/>",
"x": "<path d=\"M18 6L6 18M6 6l12 12\"/>",
"search": "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.3-4.3\"/>",
"store": "<path d=\"M3 9l1.5-5h15L21 9M4 9v11h16V9M3 9h18M9 20v-6h6v6\"/>",
"heart": "<path d=\"M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z\"/>",
"layers": "<path d=\"M12 3l9 5-9 5-9-5z\"/><path d=\"M3 13l9 5 9-5\"/>",
"copy": "<rect x=\"9\" y=\"9\" width=\"12\" height=\"12\" rx=\"2\"/><path d=\"M5 15V5a2 2 0 0 1 2-2h8\"/>",
"grid": "<rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/>"
};
const svg = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;
const EXTRA_CSS = ".wheel{position:relative;width:min(100%,240px);aspect-ratio:1;margin:14px auto 10px;touch-action:none}.wheel canvas{width:100%;height:100%;border-radius:50%;cursor:crosshair;box-shadow:var(--sh2)}\n.knob{position:absolute;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.35),0 2px 6px rgba(0,0,0,.3);pointer-events:none}\n.bright{-webkit-appearance:none;appearance:none;height:14px;min-height:0;padding:0;border-radius:99px;background:linear-gradient(90deg,#000,#fff);border:1px solid var(--line)}\n.hexrow{display:flex;gap:10px;align-items:end;margin-top:16px}.hexsw{width:54px;height:46px;border-radius:12px;flex:none;border:1px solid var(--line);box-shadow:inset 0 0 0 3px var(--panel)}\n#hex{font-family:ui-monospace,Menlo,monospace;text-transform:uppercase;letter-spacing:.05em}\n.dzpanel .seg button{display:inline-flex;align-items:center;justify-content:center;gap:6px}\n";
let s = r('src/shell.html');
import {createHash} from 'node:crypto';
import {readdirSync, rmSync, cpSync, existsSync} from 'node:fs';
// BASE is '/' on the live site (works from any path, e.g. /admin/ or later /shop). Set BASE='' for a relative preview build.
const BASE = process.env.BASE ?? '/';
const hash = b => createHash('sha256').update(b).digest('hex').slice(0, 10);
const out = join(root, 'public');
mkdirSync(out, {recursive: true});
// Clear files from earlier builds (hashed names change when content changes).
for (const f of readdirSync(out)) if (/^(app|emoji)\.[0-9a-f]{10}\.js$/.test(f)) rmSync(join(out, f));
rmSync(join(out, 'assets'), {recursive: true, force: true}); rmSync(join(out, 'vendor'), {recursive: true, force: true});
mkdirSync(join(out, 'assets'), {recursive: true});
cpSync(join(root, 'vendor'), join(out, 'vendor'), {recursive: true});
// Logo and camera mark: one cached file each instead of copies inside the page.
const logoBuf = rd(join(root, 'assets/logo-horizontal.png')), markBuf = rd(join(root, 'assets/snavvo-mark.svg'));
const logoUrl = `assets/logo.${hash(logoBuf)}.png`, markUrl = `assets/mark.${hash(markBuf)}.svg`;
wr(join(out, logoUrl), logoBuf); wr(join(out, markUrl), markBuf);
// Emoji artwork: its own cached file, loaded on demand.
const emoji = r('src/emoji.js'), emojiUrl = `emoji.${hash(emoji)}.js`;
wr(join(out, emojiUrl), emoji);
// Brand fonts (Figtree, Bricolage Grotesque; SIL Open Font License) served from our own domain:
// no request to Google before the first paint, cached for a year, the two most-used files preloaded.
const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const FONT_FILES = [['Figtree', 400, 'figtree-latin-400-normal', true], ['Figtree', 600, 'figtree-latin-600-normal'], ['Figtree', 800, 'figtree-latin-800-normal'], ['Bricolage Grotesque', '500 800', 'bricolage-grotesque-latin-opsz-normal', true]];
let fontCss = '', fontPre = '';
for (const [fam, w, f, pre] of FONT_FILES) {
  const buf = rd(join(root, `assets/fonts/${f}.woff2`)), url = `${BASE}assets/${f}.${hash(buf)}.woff2`;
  wr(join(out, `assets/${f}.${hash(buf)}.woff2`), buf);
  fontCss += `@font-face{font-family:"${fam}";font-style:normal;font-weight:${w};font-display:swap;src:url(${url}) format("woff2");unicode-range:${LATIN}}`;
  if (pre) fontPre += `<link rel="preload" href="${url}" as="font" type="font/woff2" crossorigin>`;
}
const FONTHEAD = `${fontPre}<style>${fontCss}</style>`;
s = s.replace('%%FONTHEAD%%', () => FONTHEAD);
// Public pages: title, description and address per page (src/pages.json), shared with the app.
const PAGES = JSON.parse(r('src/pages.json')), ORIGIN = 'https://www.snavvo.com';
s = s.replace('%%PAGES%%', () => JSON.stringify(PAGES));
cpSync(join(root, 'static'), out, {recursive: true});
s = s.replace('%%SITE%%', () => r('src/site.html')).replace('%%SITEJS%%', () => r('src/site.js'));
s = s.replace('%%DESIGNER%%', () => r('src/designer.js').replace('%%EMOJI_URL%%', BASE + emojiUrl).replace('%%DFONTS%%', r('src/fonts-designer.url').trim()));
s = s.replace('%%CLOUDJS%%', () => r('src/cloud.js'));
s = s.replace('%%ICONJS%%', () => 'const ICONS=' + JSON.stringify(ICONS) + ';\nconst I=n=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]||""}</svg>`;');
s = s.replace(/%%I:(\w+)%%/g, (_, n) => svg(n));
s = s.replace('#pinpad{position:fixed', () => EXTRA_CSS + '#pinpad{position:fixed');
s = s.replaceAll('%%LOGOH%%', BASE + logoUrl).replaceAll('%%LOGO%%', BASE + logoUrl).replaceAll('%%MARK%%', BASE + markUrl).replaceAll('%%BASE%%', BASE);
const left = s.match(/%%[^%\s]*%%/g);
if (left) throw new Error('Unreplaced placeholders: ' + left.slice(0, 5).join(', '));
// The app's code moves out of the page into one cached file that loads without blocking.
const APP_OPEN = '<script>\n{\n', mi = s.lastIndexOf(APP_OPEN), me = s.indexOf('</script>', mi);
if (mi < 0 || me < 0) throw new Error('Main script block not found');
// Each public page's HTML holds only its own content; the other pages are kept in <template> elements (not shown,
// not read as page text) and put back by the app script so moving between pages needs no reload.
const RESTORE = "document.querySelectorAll('template[data-sp]').forEach(function(t){t.replaceWith(t.content)});\n";
const app = '/* qrcode-generator 1.4.4, MIT, Kazuhiko Arase */\n' + r('vendor/qrcode-generator@1.4.4/qrcode.js') + '\n' + RESTORE + s.slice(mi + '<script>\n'.length, me);
const appUrl = `app.${hash(app)}.js`;
wr(join(out, appUrl), app);
// Public Supabase settings (URL and anon key only) are written into the page at build time when Vercel provides them,
// saving a blocking request. Without them (local builds) the page asks /api/config.js as before.
const SBU = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '', SBK = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
// The Turnstile site key (public) must travel with them: without it the page never runs the bot check, so sign-in
// (which Supabase now requires it for) and the booth check both fail. Same rule as api/config.js.
const TSK = /^[0-9A-Za-z_-]{10,100}$/.test(process.env.TURNSTILE_SITE_KEY || '') ? process.env.TURNSTILE_SITE_KEY : '';
const cfgTag = SBU && SBK ? `<script>window.MZ_CONFIG=${JSON.stringify({supabaseUrl: SBU, supabaseAnonKey: SBK, ...(TSK ? {turnstileSiteKey: TSK} : {})}).replace(/</g, '\\u003c')};</script>` : '<script src="/api/config.js"></script>';
const LIBS_OLD = /<script src="\/api\/config\.js"><\/script>\s*<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2\/dist\/umd\/supabase\.min\.js"><\/script>\s*<script src="[^"]*jspdf[^"]*"><\/script>\s*<script src="[^"]*qrcode[^"]*"><\/script>\s*<script src="[^"]*jszip[^"]*"><\/script>\s*/;
if (!LIBS_OLD.test(s)) throw new Error('Library script tags not found');
s = s.slice(0, mi) + `<script defer src="${BASE}${appUrl}"></script>` + s.slice(me + '</script>'.length);
s = s.replace(LIBS_OLD, `${cfgTag}\n<script defer src="${BASE}vendor/supabase-js@2.120.0/supabase.min.js"></script>\n`);
const esc = t => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const ORG_LD = JSON.stringify({'@context': 'https://schema.org', '@graph': [
  {'@type': 'Organization', '@id': ORIGIN + '/#org', name: 'Snavvo', url: ORIGIN + '/', logo: ORIGIN + '/' + logoUrl, image: ORIGIN + '/assets/og.png',
   slogan: 'Snap it. Keep it.', description: PAGES.home.desc, areaServed: {'@type': 'Country', name: 'Singapore'},
   parentOrganization: {'@type': 'Organization', name: 'Custominations'}},
  {'@type': 'WebSite', '@id': ORIGIN + '/#site', url: ORIGIN + '/', name: 'Snavvo', publisher: {'@id': ORIGIN + '/#org'}, inLanguage: 'en-SG'}]}).replace(/</g, '\\u003c');
const head = m => {const url = ORIGIN + m.path, t = esc(m.title), d = esc(m.desc), img = ORIGIN + '/assets/og.png';
  return `<title>${t}</title>\n<meta name="description" content="${d}">\n<link rel="canonical" href="${url}">\n` + (m.noindex ? '<meta name="robots" content="noindex">\n' : '') +
  `<meta property="og:type" content="website">\n<meta property="og:site_name" content="Snavvo">\n<meta property="og:locale" content="en_SG">\n<meta property="og:title" content="${t}">\n<meta property="og:description" content="${d}">\n<meta property="og:url" content="${url}">\n<meta property="og:image" content="${img}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="Snavvo. Snap it. Keep it. Photo keepsakes made in Singapore.">\n` +
  `<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="${t}">\n<meta name="twitter:description" content="${d}">\n<meta name="twitter:image" content="${img}">\n` +
  `<script type="application/ld+json">${ORG_LD}</script>`};
if (!s.includes('<!--PAGEHEAD-->')) throw new Error('Page head marker missing');
// One HTML file per public page (snavvo.com/shop is shop.html); each is the full app with its own title and description.
const SECTION = {home: 'home', activations: 'act', story: 'story', shop: 'shop', how: 'how', operators: 'operators', login: 'login', account: 'account', delivery: 'info', reprints: 'info', terms: 'info', contact: 'info', faq: 'info', privacy: 'info', vendorterms: 'info', track: 'track', rewards: 'rewards', quote: 'quote'};
const onlyPage = (html, own) => html.replace(/<main class="spage" id="sp-(\w+)"( hidden)?>[\s\S]*?<\/main>/g, (blk, id) =>
  id === own ? blk.replace(/^<main class="spage" id="sp-(\w+)" hidden>/, '<main class="spage" id="sp-$1">') : `<template data-sp="${id}">${blk.replace(/^(<main class="spage" id="sp-\w+")>/, '$1 hidden>')}</template>`);
for (const [k, m] of Object.entries(PAGES)) wr(join(out, k === 'home' ? 'index.html' : m.path.slice(1) + '.html'), onlyPage(s, SECTION[k] || 'home').replace('<!--PAGEHEAD-->', () => head(m)));
// Branded 404, robots.txt and sitemap.
wr(join(out, '404.html'), r('src/404.html').replace('%%FONTHEAD%%', () => FONTHEAD).replace('%%LOGO%%', BASE + logoUrl));
wr(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
const today = new Date().toISOString().slice(0, 10);
wr(join(out, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  Object.values(PAGES).filter(m => !m.noindex).map(m => `  <url><loc>${ORIGIN}${m.path}</loc><lastmod>${today}</lastmod></url>`).join('\n') + '\n</urlset>\n');
console.log('Built public/index.html', s.length, 'bytes;', appUrl, app.length, 'bytes;', emojiUrl, emoji.length, 'bytes');
