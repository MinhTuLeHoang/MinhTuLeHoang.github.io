import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

const POSTS_DIR = resolve('blogs/posts');
const OUT_DIR = resolve('blogs');
const SITE_URL = 'https://minhtulehoang.github.io';

/* --------------------------------------------------------------------------
   Minimal Zero-Dependency Frontmatter Parser
   -------------------------------------------------------------------------- */
function parseFrontmatter(raw) {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { data: {}, content: normalized };
  }
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { data: {}, content: normalized };
  }
  const fmBlock = normalized.slice(4, endIdx);
  const content = normalized.slice(endIdx + 5).trim();
  const data = {};

  for (const line of fmBlock.split('\n')) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) continue;
    const key = m[1];
    let val = m[2].trim();

    if (val === 'true') {
      data[key] = true;
    } else if (val === 'false') {
      data[key] = false;
    } else if (val.startsWith('[') && val.endsWith(']')) {
      data[key] = val
        .slice(1, -1)
        .split(',')
        .map((item) => item.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean);
    } else {
      data[key] = val.replace(/^["']|["']$/g, '');
    }
  }
  return { data, content };
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugify(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(d);
}

function readingTime(text) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min read`;
}

/* --------------------------------------------------------------------------
   Minimal Markdown → Semantic HTML Converter
   -------------------------------------------------------------------------- */
function renderInline(md) {
  let s = escapeHtml(md);
  // Images
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => {
    const safeSrc = src.startsWith('/') || /^https?:\/\//.test(src) || src.startsWith('.') ? src : `/blogs/images/${src}`;
    return `<img src="${safeSrc}" alt="${alt}" loading="lazy" decoding="async" />`;
  });
  // Links
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, href) => {
    const isExt = /^https?:\/\//.test(href) && !href.startsWith(SITE_URL);
    const attrs = isExt ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${href}"${attrs}>${text}</a>`;
  });
  // Inline code
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold + Italic
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  return s;
}

function renderMarkdown(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let inCode = false;
  let codeLang = '';
  let codeBuf = [];
  let listStack = []; // [{ tag: 'ul'|'ol', indent: number }]
  let paraBuf = [];

  const flushPara = () => {
    if (paraBuf.length === 0) return;
    const text = paraBuf.join(' ').trim();
    if (text) {
      if (/^!\[[^\]]*\]\([^)]+\)$/.test(text)) {
        out.push(`<p>${renderInline(text)}</p>`);
      } else {
        out.push(`<p>${renderInline(text)}</p>`);
      }
    }
    paraBuf = [];
  };

  const closeLists = (targetIndent = -1) => {
    while (listStack.length > 0 && listStack[listStack.length - 1].indent > targetIndent) {
      const top = listStack.pop();
      out.push(`</li></${top.tag}>`);
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    // Fenced code blocks
    const fence = line.match(/^```(\w*)/);
    if (fence) {
      if (!inCode) {
        flushPara();
        closeLists();
        inCode = true;
        codeLang = fence[1] || '';
        codeBuf = [];
      } else {
        const cls = codeLang ? ` class="language-${escapeHtml(codeLang)}"` : '';
        out.push(`<pre><code${cls}>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
        inCode = false;
        codeLang = '';
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }

    // Blank line
    if (!line.trim()) {
      flushPara();
      closeLists();
      continue;
    }

    // Horizontal rule
    if (/^(\*{3,}|-{3,}|_{3,})\s*$/.test(line.trim())) {
      flushPara();
      closeLists();
      out.push('<hr />');
      continue;
    }

    // Headings
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushPara();
      closeLists();
      const level = heading[1].length;
      const text = heading[2].trim();
      const id = slugify(text);
      out.push(`<h${level} id="${id}">${renderInline(text)}</h${level}>`);
      continue;
    }

    // Blockquote
    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      flushPara();
      closeLists();
      out.push(`<blockquote><p>${renderInline(quote[1])}</p></blockquote>`);
      continue;
    }

    // List item (ul / ol with simple nesting)
    const listMatch = line.match(/^(\s*)([-*]|\d+\.)\s+(.*)$/);
    if (listMatch) {
      flushPara();
      const indent = listMatch[1].length;
      const tag = /^\d+\./.test(listMatch[2]) ? 'ol' : 'ul';
      const content = listMatch[3];

      if (listStack.length === 0) {
        listStack.push({ tag, indent });
        out.push(`<${tag}><li>${renderInline(content)}`);
      } else {
        const top = listStack[listStack.length - 1];
        if (indent > top.indent) {
          listStack.push({ tag, indent });
          out.push(`<${tag}><li>${renderInline(content)}`);
        } else if (indent < top.indent) {
          closeLists(indent);
          out.push(`</li><li>${renderInline(content)}`);
        } else {
          out.push(`</li><li>${renderInline(content)}`);
        }
      }
      continue;
    }

    // Paragraph continuation inside open list item
    if (listStack.length > 0 && /^\s{2,}\S/.test(line)) {
      out.push(`<br />${renderInline(line.trim())}`);
      continue;
    }

    closeLists();
    paraBuf.push(line.trim());
  }

  flushPara();
  closeLists();
  return out.join('\n');
}

/* --------------------------------------------------------------------------
   Shared HTML Shell (100% synced with portfolio Dark/Light theme)
   -------------------------------------------------------------------------- */
function htmlShell({ title, description, canonicalPath, depthPrefix, bodyHtml }) {
  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="theme-color" content="#0a0e13" />
  <link rel="canonical" href="${SITE_URL}${canonicalPath}" />
  <link rel="icon" type="image/svg+xml" href="${depthPrefix}assets/favicon.svg" />

  <script>
    try {
      const saved = localStorage.getItem('mt-theme');
      if (saved === 'light' || saved === 'dark') {
        document.documentElement.dataset.theme = saved;
      } else {
        document.documentElement.dataset.theme = 'dark';
      }
    } catch {}
  </script>

  <style>
    html { background: #0a0e13; color: #f1f5f9; }
    html[data-theme="light"] { background: #f6f7f9; color: #0f172a; }
    body { margin: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  </style>

  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" />

  <link rel="stylesheet" href="${depthPrefix}assets/styles.css" />
  <link rel="stylesheet" href="${depthPrefix}blogs/blog.css" />
  <script type="module" src="${depthPrefix}assets/app.js"></script>
</head>
<body>
  <div class="scroll-progress" aria-hidden="true"></div>
  <div class="ambient-bg" aria-hidden="true">
    <div class="ambient-orb ambient-orb--1"></div>
    <div class="ambient-orb ambient-orb--2"></div>
  </div>

  <header class="site-header">
    <div class="container nav-inner">
      <a href="${depthPrefix}" class="brand" aria-label="Back to portfolio">
        <span class="brand-mark" aria-hidden="true">MT</span>
        <span>minhtu.dev</span>
      </a>

      <nav aria-label="Blog navigation">
        <ul class="nav-links">
          <li><a href="${depthPrefix}">Portfolio</a></li>
          <li><a href="${depthPrefix}blogs/" aria-current="true">Blog</a></li>
          <li><a href="https://github.com/MinhTuLeHoang" target="_blank" rel="noopener noreferrer">GitHub</a></li>
        </ul>
      </nav>

      <div class="nav-actions">
        <button id="cmd-open-btn" class="icon-btn" type="button" aria-label="Open command palette">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7"></circle>
            <path d="m20 20-3.5-3.5"></path>
          </svg>
          <span>Menu</span>
          <span class="kbd-hint">⌘ + K</span>
        </button>

        <button id="theme-toggle" class="icon-btn" type="button" aria-label="Toggle color theme">
          <svg class="theme-icon-moon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
          </svg>
          <svg class="theme-icon-sun" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="12" cy="12" r="4"></circle>
            <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"></path>
          </svg>
        </button>
      </div>
    </div>
  </header>

  <main>
    ${bodyHtml}
  </main>

  <footer class="site-footer">
    <div class="container footer-inner">
      <div>© 2026 Minh Tú Lê Hoàng · Powered by Markdown &amp; Pages CMS</div>
      <div class="footer-links">
        <a href="${depthPrefix}">← Portfolio</a>
        <a href="${depthPrefix}blogs/">All Posts</a>
        <a href="https://github.com/MinhTuLeHoang" target="_blank" rel="noopener noreferrer">GitHub</a>
      </div>
    </div>
  </footer>

  <div id="toast" class="toast" role="status" aria-live="polite"></div>
</body>
</html>
`;
}

/* --------------------------------------------------------------------------
   Build Pipeline
   -------------------------------------------------------------------------- */
function main() {
  if (!existsSync(POSTS_DIR)) {
    mkdirSync(POSTS_DIR, { recursive: true });
  }

  const files = readdirSync(POSTS_DIR).filter((f) => f.endsWith('.md'));
  const posts = [];

  for (const file of files) {
    const raw = readFileSync(join(POSTS_DIR, file), 'utf8');
    const { data, content } = parseFrontmatter(raw);
    if (data.draft === true) continue;

    const baseSlug = slugify(basename(file, '.md').replace(/^\d{4}-\d{2}-\d{2}-/, ''));
    const slug = baseSlug || slugify(data.title || basename(file, '.md'));
    const post = {
      slug,
      title: data.title || slug,
      date: data.date || '',
      formattedDate: formatDate(data.date),
      description: data.description || content.slice(0, 160).replace(/[#*_`]/g, '').trim(),
      tags: Array.isArray(data.tags) ? data.tags : [],
      cover: data.cover || '',
      readTime: readingTime(content),
      html: renderMarkdown(content),
    };
    posts.push(post);
  }

  posts.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  // 1. Generate each post page at blogs/<slug>/index.html
  for (const post of posts) {
    const postDir = join(OUT_DIR, post.slug);
    mkdirSync(postDir, { recursive: true });

    const tagsHtml = post.tags
      .map((t) => `<span class="tag">${escapeHtml(t)}</span>`)
      .join('');

    const coverHtml = post.cover
      ? `<img class="article-cover" src="${escapeHtml(post.cover)}" alt="${escapeHtml(post.title)}" loading="eager" fetchpriority="high" />`
      : '';

    const bodyHtml = `
      <article class="article-wrap">
        <a href="../" class="article-back">← Back to all posts</a>
        <header class="article-header">
          <div class="post-meta">
            ${post.formattedDate ? `<time datetime="${escapeHtml(post.date)}">${escapeHtml(post.formattedDate)}</time>` : ''}
            <span>·</span>
            <span>${escapeHtml(post.readTime)}</span>
          </div>
          <h1 class="article-title">${escapeHtml(post.title)}</h1>
          ${post.description ? `<p class="article-summary">${escapeHtml(post.description)}</p>` : ''}
          ${tagsHtml ? `<div class="tag-row">${tagsHtml}</div>` : ''}
        </header>
        ${coverHtml}
        <div class="prose">
          ${post.html}
        </div>
      </article>
    `;

    const pageHtml = htmlShell({
      title: `${post.title} — Minh Tú Lê Hoàng`,
      description: post.description,
      canonicalPath: `/blogs/${post.slug}/`,
      depthPrefix: '../../',
      bodyHtml,
    });

    writeFileSync(join(postDir, 'index.html'), pageHtml, 'utf8');
  }

  // 2. Generate blogs/index.html
  const cardsHtml = posts.length
    ? posts
        .map((post) => {
          const tagsHtml = post.tags
            .map((t) => `<span class="tag">${escapeHtml(t)}</span>`)
            .join('');
          const coverThumb = post.cover
            ? `<img class="post-cover-thumb" src="${escapeHtml(post.cover)}" alt="" loading="lazy" />`
            : '';
          return `
            <a class="post-card${post.cover ? '' : ' post-card--no-cover'}" href="./${encodeURIComponent(post.slug)}/">
              <div>
                <div class="post-meta">
                  ${post.formattedDate ? `<time datetime="${escapeHtml(post.date)}">${escapeHtml(post.formattedDate)}</time>` : ''}
                  <span>·</span>
                  <span>${escapeHtml(post.readTime)}</span>
                </div>
                <h2 class="post-card-title">${escapeHtml(post.title)}</h2>
                <p class="post-card-desc">${escapeHtml(post.description)}</p>
                ${tagsHtml ? `<div class="tag-row">${tagsHtml}</div>` : ''}
              </div>
              ${coverThumb}
            </a>
          `;
        })
        .join('\n')
    : `<div class="empty-state"><p>No published posts yet. Add a Markdown post via Pages CMS in <code>blogs/posts/</code>.</p></div>`;

  const indexBody = `
    <section class="blog-hero">
      <div class="container">
        <p class="eyebrow">Writing &amp; Notes</p>
        <h1 class="blog-hero-title">Minh Tú’s Tech Blog</h1>
        <p class="blog-hero-desc">
          Engineering notes on frontend performance, system design, game dev experiments, and lessons learned shipping software.
          <em>“Knowledge Shared = Knowledge²”</em>
        </p>
      </div>
    </section>

    <section class="container">
      <div class="blog-list">
        ${cardsHtml}
      </div>
    </section>
  `;

  writeFileSync(
    join(OUT_DIR, 'index.html'),
    htmlShell({
      title: 'Blog — Minh Tú Lê Hoàng',
      description: 'Engineering notes and articles by Minh Tú Lê Hoàng — Senior Frontend Developer.',
      canonicalPath: '/blogs/',
      depthPrefix: '../',
      bodyHtml: indexBody,
    }),
    'utf8'
  );

  // 3. Keep legacy /blogs/post/system-design/ redirecting cleanly to new URL
  const legacySysDesign = resolve('blogs/post/system-design');
  if (existsSync(legacySysDesign)) {
    writeFileSync(
      join(legacySysDesign, 'index.html'),
      `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta http-equiv="refresh" content="0; url=/blogs/system-design/" /><link rel="canonical" href="${SITE_URL}/blogs/system-design/" /><title>Redirecting...</title></head><body><p>Moved to <a href="/blogs/system-design/">/blogs/system-design/</a>.</p></body></html>\n`,
      'utf8'
    );
  }

  // 4. Emit lightweight JSON search index for the shared Command Palette
  const searchIndex = posts.map((p) => ({
    slug: p.slug,
    title: p.title,
    description: p.description,
    tags: p.tags,
    date: p.date,
    url: `/blogs/${p.slug}/`,
  }));
  writeFileSync(join(OUT_DIR, 'posts-index.json'), `${JSON.stringify(searchIndex, null, 2)}\n`, 'utf8');

  console.log(`Built ${posts.length} blog post(s) into ${OUT_DIR}`);
}

main();
