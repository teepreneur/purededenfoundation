#!/usr/bin/env node
/*
 * Builds a full, crawlable static page for every story in the NEWS array
 * of assets/js/main.js, at stories/<id>/index.html.
 *
 * Run from the repository root after adding or editing a story:
 *   node tools/build-stories.js
 *
 * The <head> (title, description, canonical, Open Graph, structured data)
 * of an existing story page is kept as is; only the body is regenerated.
 * New stories get a <head> generated from their data.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = 'https://pureedenfoundation.com';
const UP = '../../';

/* ---------- Load NEWS from main.js ---------- */
const mainJs = fs.readFileSync(path.join(ROOT, 'assets/js/main.js'), 'utf8');
const imgMatch = mainJs.match(/const IMG = '([^']*)';/);
const newsMatch = mainJs.match(/const NEWS = (\[[\s\S]*?\n  \]);/);
if (!imgMatch || !newsMatch) throw new Error('Could not find IMG / NEWS in assets/js/main.js');
const NEWS = new Function('IMG', 'return ' + newsMatch[1] + ';')(imgMatch[1]);

/* ---------- Helpers ---------- */
const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
// Reuse the home page footer, with links rewritten to work from /stories/<id>/.
const footer = indexHtml.match(/  <footer class="site-footer">[\s\S]*?<\/footer>/)[0]
  .replace(/href="#/g, 'href="' + UP + '#')
  .replace(/src="assets\//g, 'src="' + UP + 'assets/');

function header() {
  return `  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="${UP}" aria-label="Pure Eden Foundation home">
        <img src="${UP}assets/logo/logo-color.png" alt="Pure Eden Foundation">
      </a>
      <nav class="nav" aria-label="Primary">
        <a href="${UP}">Home</a>
        <a href="${UP}#about">About Us</a>
        <a href="${UP}#news">News &amp; Events</a>
        <a href="${UP}#team">Our Team</a>
        <a class="btn btn-green btn-sm" href="${UP}#events">Get Involved</a>
      </nav>
      <div class="header-cta">
        <a class="btn btn-green btn-sm" href="${UP}#events">Get Involved</a>
        <button class="nav-toggle" aria-label="Toggle menu" aria-expanded="false">
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>
  </header>`;
}

function generatedHead(a, url) {
  const desc = esc(a.excerpt);
  const img = SITE + '/' + a.hero;
  const ld = {
    '@context': 'https://schema.org', '@type': 'NewsArticle',
    headline: a.title, description: a.excerpt, image: [img],
    author: { '@type': 'Organization', name: 'PureEden Foundation' },
    publisher: { '@type': 'Organization', name: 'PureEden Foundation',
      logo: { '@type': 'ImageObject', url: SITE + '/assets/logo/logo-color.png' } },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url }
  };
  return `<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(a.title)} — PureEden Foundation</title>
  <meta name="description" content="${desc}">
  <meta name="robots" content="index, follow">
  <meta name="theme-color" content="#1c8a4e">
  <link rel="canonical" href="${url}">

  <!-- Open Graph -->
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="PureEden Foundation">
  <meta property="og:locale" content="en_GH">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${esc(a.title)}">
  <meta property="og:description" content="${desc}">
  <meta property="og:image" content="${img}">
  <meta property="og:image:alt" content="${esc(a.title)}">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(a.title)}">
  <meta name="twitter:description" content="${desc}">
  <meta name="twitter:image" content="${img}">
  <meta name="twitter:image:alt" content="${esc(a.title)}">

  <link rel="icon" type="image/png" href="${UP}assets/logo/favicon-512.png">
  <script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>`;
}

const STYLES = `  <link rel="apple-touch-icon" href="${UP}assets/logo/favicon-512.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,500&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${UP}assets/css/styles.css">
  <style>
    .article-gallery a { display: block; }
    .article-gallery img { width: 100%; height: 100%; }
    a.more-card { display: block; color: inherit; text-decoration: none; }
    a.back-link { text-decoration: none; }
  </style>
</head>`;

function head(a, url, existing) {
  let h = existing && existing.match(/<head>[\s\S]*?<\/head>/);
  h = h ? h[0] : generatedHead(a, url);
  // Drop the old instant redirect and any previously injected styles.
  h = h.replace(/\s*<script>\s*window\.location\.replace\([^<]*<\/script>/, '');
  h = h.replace(/\s*<link rel="apple-touch-icon"[\s\S]*<\/head>/, '\n</head>');
  return h.replace(/\n?<\/head>$/, '\n' + STYLES);
}

function article(a, url) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(a.title);
  const gallery = (a.gallery || []).map((s, i) =>
    `        <a href="${UP}${s}" target="_blank" rel="noopener"><img src="${UP}${s}" alt="${esc(a.title)} — photo ${i + 1}" loading="lazy"></a>`
  ).join('\n');
  const more = NEWS.filter((n) => n.id !== a.id).slice(0, 3).map((n) =>
    `        <a class="more-card" href="${UP}stories/${n.id}/">
          <div class="thumb"><img src="${UP}${n.hero}" alt="${esc(n.title)}" loading="lazy"></div>
          <div class="body"><div class="kicker">${esc(n.tag)}</div><h4>${esc(n.title)}</h4><div class="date">${esc(n.date)}</div></div>
        </a>`
  ).join('\n');

  return `  <main id="article-view">
    <article class="article">
      <a class="back-link" href="${UP}#news">← Back to News &amp; Updates</a>
      <div class="news-meta"><span class="pill">${esc(a.tag)}</span><span class="date">${esc(a.date)}</span></div>
      <h1>${esc(a.title)}</h1>
      <div class="share-row"><span class="lbl">Share</span>
        <a href="https://www.facebook.com/sharer/sharer.php?u=${u}" target="_blank" rel="noopener">Facebook</a>
        <a href="https://twitter.com/intent/tweet?text=${t}&amp;url=${u}" target="_blank" rel="noopener">X</a>
        <a href="https://www.linkedin.com/sharing/share-offsite/?url=${u}" target="_blank" rel="noopener">LinkedIn</a>
        <a href="https://wa.me/?text=${encodeURIComponent(a.title + ' ' + url)}" target="_blank" rel="noopener">WhatsApp</a>
        <button class="copy" data-copy="${url}">Copy Link</button>
      </div>
      <div class="article-hero"><img src="${UP}${a.hero}" alt="${esc(a.title)}"></div>
      <div class="article-body">
${a.body.map((p) => '        <p>' + esc(p) + '</p>').join('\n')}
      </div>
${gallery ? '      <div class="article-gallery">\n' + gallery + '\n      </div>\n' : ''}    </article>
    <div class="more-stories"><div class="divider"></div>
      <h2 class="section-title" style="margin-bottom:26px;">More Stories</h2>
      <div class="more-grid">
${more}
      </div>
    </div>
  </main>`;
}

const SCRIPT = `  <script>
    (function () {
      var header = document.querySelector('.site-header');
      var toggle = document.querySelector('.nav-toggle');
      toggle.addEventListener('click', function () {
        header.classList.toggle('menu-open');
        toggle.setAttribute('aria-expanded', header.classList.contains('menu-open'));
      });
      var copy = document.querySelector('[data-copy]');
      copy.addEventListener('click', function () {
        if (navigator.clipboard) navigator.clipboard.writeText(copy.dataset.copy).catch(function () {});
        copy.textContent = 'Link Copied';
        setTimeout(function () { copy.textContent = 'Copy Link'; }, 1800);
      });
      var y = document.getElementById('year');
      if (y) y.textContent = new Date().getFullYear();
    })();
  </script>`;

/* ---------- Build ---------- */
NEWS.forEach((a) => {
  const dir = path.join(ROOT, 'stories', a.id);
  const file = path.join(dir, 'index.html');
  const url = SITE + '/stories/' + a.id + '/';
  const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  const html = `<!DOCTYPE html>
<html lang="en">
${head(a, url, existing)}
<body>

${header()}

${article(a, url)}

${footer}

${SCRIPT}
</body>
</html>
`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, html);
  console.log('built', path.relative(ROOT, file), existing ? '' : '(new — add it to sitemap.xml)');
});
