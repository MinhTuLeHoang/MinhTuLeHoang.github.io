import { initCommandPalette } from './command-palette.js';

// Minh Tú Lê Hoàng — Portfolio Interactive Layer
// Zero-dependency, compositor-first, progressive enhancement

const root = document.documentElement;
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isFinePointer = window.matchMedia('(pointer: fine)').matches;

/* --------------------------------------------------------------------------
   1. Toast Feedback
   -------------------------------------------------------------------------- */
const toastEl = document.getElementById('toast');
let toastTimer = null;

function showToast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2200);
}

/* --------------------------------------------------------------------------
   2. Theme Toggle (with View Transitions circular reveal where supported)
   -------------------------------------------------------------------------- */
const themeToggle = document.getElementById('theme-toggle');

function applyTheme(next) {
  root.dataset.theme = next;
  try {
    localStorage.setItem('mt-theme', next);
  } catch {
    // ignore storage errors
  }
  if (themeToggle) {
    themeToggle.setAttribute(
      'aria-label',
      next === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
    );
  }
}

function toggleTheme(event) {
  const next = root.dataset.theme === 'light' ? 'dark' : 'light';
  const canAnimate =
    !prefersReducedMotion &&
    typeof document.startViewTransition === 'function' &&
    event &&
    typeof event.clientX === 'number';

  if (!canAnimate) {
    applyTheme(next);
    showToast(`Theme: ${next}`);
    return;
  }

  const transition = document.startViewTransition(() => applyTheme(next));
  transition.ready.then(() => {
    const x = event.clientX || window.innerWidth - 40;
    const y = event.clientY || 32;
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );
    document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${maxRadius}px at ${x}px ${y}px)`,
        ],
      },
      {
        duration: 420,
        easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        pseudoElement: '::view-transition-new(root)',
      }
    );
  }).catch(() => {});
}

themeToggle?.addEventListener('click', toggleTheme);

/* --------------------------------------------------------------------------
   3. Live Ho Chi Minh City Clock (UTC+7)
   -------------------------------------------------------------------------- */
const clockEl = document.getElementById('hcm-clock');
if (clockEl) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const updateClock = () => {
    clockEl.textContent = `${fmt.format(new Date())} ICT`;
  };
  updateClock();
  setInterval(updateClock, 30_000);
}

/* --------------------------------------------------------------------------
   4. Cold-Start Performance Readout
   -------------------------------------------------------------------------- */
const perfEls = document.querySelectorAll('[data-perf-readout]');
function renderPerf() {
  const nav = performance.getEntriesByType?.('navigation')?.[0];
  const ms = nav && nav.domInteractive > 0 ? Math.round(nav.domInteractive) : Math.round(performance.now());
  const label = `cold paint ~${ms}ms`;
  perfEls.forEach((el) => {
    el.textContent = label;
  });
}
if (document.readyState === 'complete') {
  requestAnimationFrame(renderPerf);
} else {
  window.addEventListener('load', () => requestAnimationFrame(renderPerf), { once: true });
}

/* --------------------------------------------------------------------------
   4b. Hero Stats Count-Up Animation (onload, reduced-motion aware)
   -------------------------------------------------------------------------- */
const statValueEls = document.querySelectorAll('.hero-stats .stat-value');
if (statValueEls.length > 0 && !prefersReducedMotion) {
  const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);
  const statTargets = [...statValueEls]
    .map((el) => {
      const raw = el.textContent.trim();
      const match = raw.match(/^([^\d.-]*)([\d,]+(?:\.\d+)?)(.*)$/);
      if (!match) return null;
      const [, prefix, numStr, suffix] = match;
      const hasCommas = numStr.includes(',');
      const normalized = numStr.replace(/,/g, '');
      const target = Number.parseFloat(normalized);
      if (!Number.isFinite(target)) return null;
      const decimals = (normalized.split('.')[1] || '').length;
      return { el, raw, prefix, suffix, target, decimals, hasCommas };
    })
    .filter(Boolean);

  const formatStatValue = (item, value) => {
    const num = item.decimals > 0 ? value.toFixed(item.decimals) : String(Math.round(value));
    const formatted = item.hasCommas
      ? Number(num).toLocaleString('en-US', {
          minimumFractionDigits: item.decimals,
          maximumFractionDigits: item.decimals,
        })
      : num;
    return `${item.prefix}${formatted}${item.suffix}`;
  };

  statTargets.forEach((item, index) => {
    // Keep the final value accessible while visually starting from 0
    item.el.setAttribute('aria-label', item.raw);
    item.el.textContent = formatStatValue(item, 0);

    const startDelay = 280 + index * 70;
    const duration = item.target >= 100 ? 1200 : 950;
    const startTime = performance.now() + startDelay;

    const step = (now) => {
      if (now < startTime) {
        requestAnimationFrame(step);
        return;
      }
      const progress = Math.min(1, (now - startTime) / duration);
      if (progress >= 1) {
        item.el.textContent = item.raw;
        return;
      }
      const current = item.target * easeOutQuart(progress);
      item.el.textContent = formatStatValue(item, current);
      requestAnimationFrame(step);
    };

    requestAnimationFrame(step);
  });
}

/* --------------------------------------------------------------------------
   5. Spotlight Cursor Glow & Hero 3D Tilt (compositor-only, rAF throttled)
   -------------------------------------------------------------------------- */
if (isFinePointer && !prefersReducedMotion) {
  const spotTargets = document.querySelectorAll('.spot-card, .code-card');
  spotTargets.forEach((card) => {
    let rafId = null;
    card.addEventListener('pointermove', (e) => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        card.style.setProperty('--mx', `${x}px`);
        card.style.setProperty('--my', `${y}px`);

        if (card.classList.contains('code-card')) {
          const rx = ((y / rect.height) - 0.5) * -6;
          const ry = ((x / rect.width) - 0.5) * 6;
          card.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
        }
        rafId = null;
      });
    });

    card.addEventListener('pointerleave', () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (card.classList.contains('code-card')) {
        card.style.transform = 'rotateX(0deg) rotateY(0deg)';
      }
    });
  });

  // Subtle magnetic pull on primary CTA buttons
  document.querySelectorAll('[data-magnetic]').forEach((btn) => {
    btn.addEventListener('pointermove', (e) => {
      const rect = btn.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.16;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.18;
      btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    });
    btn.addEventListener('pointerleave', () => {
      btn.style.transform = '';
    });
  });
}

/* --------------------------------------------------------------------------
   6. Interactive Code Card Tabs + Copy Button
   -------------------------------------------------------------------------- */
const codeTabs = document.querySelectorAll('.code-tab');
const codePanels = document.querySelectorAll('.code-panel');
const copyCodeBtn = document.getElementById('copy-code-btn');

codeTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    const targetId = tab.getAttribute('aria-controls');
    codeTabs.forEach((t) => t.setAttribute('aria-selected', String(t === tab)));
    codePanels.forEach((p) => {
      p.hidden = p.id !== targetId;
    });
  });
});

copyCodeBtn?.addEventListener('click', async () => {
  const activePanel = [...codePanels].find((p) => !p.hidden);
  if (!activePanel) return;
  try {
    await navigator.clipboard.writeText(activePanel.innerText.trim());
    copyCodeBtn.textContent = 'Copied!';
    showToast('Snippet copied to clipboard');
    setTimeout(() => {
      copyCodeBtn.textContent = 'Copy';
    }, 1600);
  } catch {
    showToast('Copy unavailable in this browser');
  }
});

/* --------------------------------------------------------------------------
   8. Project Filter Tabs (with View Transitions)
   -------------------------------------------------------------------------- */
const filterBtns = document.querySelectorAll('.filter-btn');
const projectCards = document.querySelectorAll('.project-card');

function applyFilter(filter) {
  filterBtns.forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.filter === filter));
  });
  projectCards.forEach((card) => {
    const cats = (card.dataset.category || '').split(' ');
    card.hidden = filter !== 'all' && !cats.includes(filter);
  });
}

filterBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const nextFilter = btn.dataset.filter || 'all';
    if (!prefersReducedMotion && typeof document.startViewTransition === 'function') {
      document.startViewTransition(() => applyFilter(nextFilter));
    } else {
      applyFilter(nextFilter);
    }
  });
});

/* --------------------------------------------------------------------------
   9. Copy Email Helper
   -------------------------------------------------------------------------- */
document.querySelectorAll('[data-copy-email]').forEach((el) => {
  el.addEventListener('click', async () => {
    const email = el.dataset.copyEmail;
    if (!email) return;
    try {
      await navigator.clipboard.writeText(email);
      showToast(`Copied ${email}`);
    } catch {
      showToast(email);
    }
  });
});

/* --------------------------------------------------------------------------
   10. Shared Command Palette (portfolio + blog posts fuzzy search)
   -------------------------------------------------------------------------- */
const isBlogPage = window.location.pathname.includes('/blogs');

const sharedItems = isBlogPage
  ? [
      { label: 'All Blog Posts', meta: '/blogs/', keywords: 'blog index articles notes', href: '/blogs/' },
      { label: 'Back to Portfolio', meta: 'Home', keywords: 'portfolio home minhtu', href: '/' },
      { label: 'Toggle Dark / Light Theme', meta: 'Action', keywords: 'mode appearance color', action: 'theme' },
      { label: 'Copy Email Address', meta: 'Clipboard', keywords: 'mail contact gmail', action: 'copy-email', email: 'minhtulehoang1302@gmail.com' },
      { label: 'Visit GitHub Profile', meta: 'External', keywords: 'code repos', href: 'https://github.com/MinhTuLeHoang', external: true },
      { label: 'Visit LinkedIn Profile', meta: 'External', keywords: 'social network', href: 'https://www.linkedin.com/in/minh-t%c3%ba-l%c3%aa-ho%c3%a0ng-b679761b6/', external: true },
    ]
  : [
      { label: 'About Me', meta: 'Section', keywords: 'bio profile', href: '#about' },
      { label: 'Experience & Education', meta: 'Section', keywords: 'work career school hcmut tdn zalopay', href: '#experience' },
      { label: 'Projects Showcase', meta: 'Section', keywords: 'work portfolio apps', href: '#projects' },
      { label: 'Tech Stack', meta: 'Section', keywords: 'skills tools languages toolbox', href: '#stack' },
      { label: 'Open Tech Blog', meta: '/blogs/', keywords: 'articles writing notes', href: './blogs/' },
      { label: 'Toggle Dark / Light Theme', meta: 'Action', keywords: 'mode appearance color', action: 'theme' },
      { label: 'Copy Email Address', meta: 'Clipboard', keywords: 'mail contact gmail', action: 'copy-email', email: 'minhtulehoang1302@gmail.com' },
      { label: 'Visit GitHub Profile', meta: 'External', keywords: 'code repos', href: 'https://github.com/MinhTuLeHoang', external: true },
      { label: 'Visit LinkedIn Profile', meta: 'External', keywords: 'social network', href: 'https://www.linkedin.com/in/minh-t%c3%ba-l%c3%aa-ho%c3%a0ng-b679761b6/', external: true },
    ];

async function loadBlogPostsForPalette() {
  const res = await fetch('/blogs/posts-index.json');
  if (!res.ok) return [];
  const posts = await res.json();
  return posts.map((post) => ({
    label: post.title,
    meta: 'Blog Post',
    keywords: [post.description || '', ...(post.tags || []), post.slug || ''].join(' '),
    href: post.url,
  }));
}

initCommandPalette({
  items: sharedItems,
  loadExtraItems: loadBlogPostsForPalette,
  placeholder: isBlogPage
    ? 'Search blog posts, tags, or commands...'
    : 'Jump to section, search posts, toggle theme...',
  handlers: {
    onTheme: () => toggleTheme(),
    onCopyEmail: (email) => {
      navigator.clipboard?.writeText(email).then(
        () => showToast(`Copied ${email}`),
        () => showToast(email)
      );
    },
  },
});

/* --------------------------------------------------------------------------
   11. Fallbacks for Scroll-Driven Animations (non-supporting browsers)
   -------------------------------------------------------------------------- */
if (!prefersReducedMotion) {
  if (!CSS.supports('animation-timeline', 'scroll()')) {
    const progressBar = document.querySelector('.scroll-progress');
    if (progressBar) {
      let ticking = false;
      window.addEventListener(
        'scroll',
        () => {
          if (ticking) return;
          ticking = true;
          requestAnimationFrame(() => {
            const max = document.documentElement.scrollHeight - window.innerHeight;
            const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
            progressBar.style.transform = `scaleX(${ratio})`;
            ticking = false;
          });
        },
        { passive: true }
      );
    }
  }

  const reveals = [...document.querySelectorAll('.reveal')];
  if (reveals.length > 0) {
    let lastScrollY = window.scrollY;
    let scrollingDown = true;

    window.addEventListener(
      'scroll',
      () => {
        const currentY = window.scrollY;
        if (currentY !== lastScrollY) {
          scrollingDown = currentY > lastScrollY;
          lastScrollY = currentY;
        }
      },
      { passive: true }
    );

    // Initialize starting states so above-the-fold stays visible and below-the-fold is primed
    reveals.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92) {
        el.classList.add('is-reveal-static');
      } else {
        el.classList.add('is-reveal-hidden');
      }
    });

    const io = new IntersectionObserver(
      (entries) => {
        let staggerIdx = 0;
        entries.forEach((entry) => {
          const el = entry.target;

          if (entry.isIntersecting) {
            if (el.classList.contains('is-reveal-static')) return;

            if (scrollingDown) {
              const delay = Math.min(staggerIdx * 70, 280);
              staggerIdx += 1;
              el.style.setProperty('--reveal-delay', `${delay}ms`);
              el.classList.remove('is-reveal-hidden');
              el.classList.add('is-reveal-visible');
            } else {
              // Entering while scrolling up: show immediately with no animation
              el.style.removeProperty('--reveal-delay');
              el.classList.remove('is-reveal-hidden', 'is-reveal-visible');
              el.classList.add('is-reveal-static');
            }
          } else {
            const rect = entry.boundingClientRect;
            if (rect.top >= window.innerHeight - 60) {
              // Exited off the bottom (user scrolled UP past it): reset so downward scroll replays
              el.style.removeProperty('--reveal-delay');
              el.classList.remove('is-reveal-visible', 'is-reveal-static');
              el.classList.add('is-reveal-hidden');
            } else if (rect.bottom <= 60) {
              // Exited off the top (user scrolled DOWN past it): lock static so scrolling UP shows no animation
              el.style.removeProperty('--reveal-delay');
              el.classList.remove('is-reveal-hidden', 'is-reveal-visible');
              el.classList.add('is-reveal-static');
            }
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -36px 0px' }
    );

    reveals.forEach((el) => io.observe(el));
  }
}

/* --------------------------------------------------------------------------
   12. Hero Code Window Close -> Orbital Atom -> Explosion -> Restore
   -------------------------------------------------------------------------- */
const heroVisual = document.getElementById('hero-visual');
const winCloseBtn = document.getElementById('win-close-btn');
const codeAtom = document.getElementById('code-atom');
const codeAtomStage = document.getElementById('code-atom-stage');
const atomOrbitMain = document.getElementById('atom-orbit-main');
const atomOrbitOuter = document.getElementById('atom-orbit-outer');
const atomNucleus = document.getElementById('atom-nucleus');
const atomFxLayer = document.getElementById('atom-fx-layer');

if (heroVisual && winCloseBtn && codeAtom && atomOrbitMain && atomOrbitOuter && atomNucleus && atomFxLayer) {
  const MAIN_RADIUS = 87;
  const OUTER_RADIUS = 111;

  // 2 base electrons (always visible) + 6 extra electrons that spawn as energy rises
  const ELECTRON_SPECS = [
    { ring: 'main', color: '#ff7a59', baseAngle: -Math.PI * 0.58, threshold: 0, dir: 1 },
    { ring: 'main', color: '#14e2c1', baseAngle: Math.PI * 0.42, threshold: 0, dir: 1 },
    { ring: 'main', color: '#38bdf8', baseAngle: Math.PI * 0.92, threshold: 0.16, dir: 1 },
    { ring: 'main', color: '#f5b942', baseAngle: -Math.PI * 0.08, threshold: 0.30, dir: 1 },
    { ring: 'outer', color: '#14e2c1', baseAngle: 0, threshold: 0.44, dir: -1 },
    { ring: 'outer', color: '#ff7a59', baseAngle: Math.PI, threshold: 0.58, dir: -1 },
    { ring: 'outer', color: '#38bdf8', baseAngle: Math.PI * 0.5, threshold: 0.72, dir: -1 },
    { ring: 'outer', color: '#f5b942', baseAngle: Math.PI * 1.5, threshold: 0.84, dir: -1 },
  ];

  const electronEls = ELECTRON_SPECS.map((spec) => {
    const el = document.createElement('span');
    el.className = 'atom-electron';
    el.style.setProperty('--e-color', spec.color);
    el.style.opacity = spec.threshold === 0 ? '1' : '0';
    codeAtom.appendChild(el);
    return { el, spec, angle: spec.baseAngle };
  });

  let isClosed = false;
  let isHovering = false;
  let isExploding = false;
  let energy = 0;
  let rafId = null;
  let lastTs = 0;

  function renderAtom() {
    codeAtom.style.setProperty('--energy', energy.toFixed(3));
    codeAtom.classList.toggle('is-energizing', energy > 0.02);
    atomOrbitOuter.classList.toggle('is-visible', energy > 0.28);

    // Subtle nucleus shake & scale as it nears critical energy
    if (energy > 0.12 && !prefersReducedMotion) {
      const shake = Math.pow(energy, 2.2) * 3.8;
      const dx = (Math.random() - 0.5) * 2 * shake;
      const dy = (Math.random() - 0.5) * 2 * shake;
      const scale = 1 + energy * 0.12;
      atomNucleus.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
    } else {
      atomNucleus.style.transform = '';
    }

    electronEls.forEach(({ el, spec, angle }) => {
      const radius = spec.ring === 'main' ? MAIN_RADIUS : OUTER_RADIUS;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      const visible = spec.threshold === 0 || energy >= spec.threshold;
      const scale = visible ? (spec.threshold === 0 ? 1 + energy * 0.25 : Math.min(1, (energy - spec.threshold) * 8) * (0.95 + energy * 0.25)) : 0.2;
      el.style.opacity = visible ? '1' : '0';
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
    });
  }

  function spawnExplosion() {
    atomFxLayer.innerHTML = '';

    const shockwave = document.createElement('span');
    shockwave.className = 'atom-shockwave';
    atomFxLayer.appendChild(shockwave);

    const colors = ['#14e2c1', '#ff7a59', '#38bdf8', '#f5b942', '#f1f5f9'];
    const count = 24;
    for (let i = 0; i < count; i += 1) {
      const spark = document.createElement('span');
      spark.className = 'atom-spark';
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.28;
      const dist = 80 + Math.random() * 125;
      const size = 4 + Math.random() * 7;
      spark.style.width = `${size.toFixed(1)}px`;
      spark.style.height = `${size.toFixed(1)}px`;
      spark.style.setProperty('--s-color', colors[i % colors.length]);
      spark.style.setProperty('--sx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
      spark.style.setProperty('--sy', `${(Math.sin(angle) * dist).toFixed(1)}px`);
      spark.style.setProperty('--s-dur', `${(0.45 + Math.random() * 0.25).toFixed(2)}s`);
      atomFxLayer.appendChild(spark);
    }

    setTimeout(() => {
      atomFxLayer.innerHTML = '';
    }, 800);
  }

  let atomCursorEl = null;

  function preloadAtomCursor() {
    if (!isFinePointer || atomCursorEl) return;
    const el = document.createElement('div');
    el.id = 'atom-cursor';
    el.className = 'atom-cursor';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `
      <svg class="atom-cursor-arrow" viewBox="0 0 20 24" fill="none" aria-hidden="true">
        <path d="M2.2 1.8L2.2 19.6L6.7 15.3L10.1 22.1L12.8 20.8L9.5 14.1L15.6 13.7L2.2 1.8Z" fill="#0F172A" stroke="#F8FAFC" stroke-width="1.6" stroke-linejoin="round"/>
      </svg>
      <svg class="atom-cursor-gear" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="3.4" fill="#0B1117"></circle>
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"></path>
      </svg>
    `;
    document.body.appendChild(el);
    atomCursorEl = el;
    // Force early style/layer warm-up so first hover shows instantly
    void el.offsetWidth;
  }

  function hideAtomCursor() {
    atomCursorEl?.classList.remove('is-visible');
  }

  function updateAtomCursorPos(e) {
    if (!atomCursorEl) return;
    atomCursorEl.style.transform = `translate3d(${(e.clientX - 2).toFixed(1)}px, ${(e.clientY - 2).toFixed(1)}px, 0)`;
  }

  function triggerExplosionAndRestore() {
    if (isExploding) return;
    isExploding = true;
    isHovering = false;
    hideAtomCursor();

    // Explode & pop the window open IMMEDIATELY on the exact same frame — zero pause, zero frozen electrons
    spawnExplosion();
    heroVisual.classList.remove('is-closed');
    heroVisual.classList.add('is-exploding', 'is-restoring');
    codeAtomStage?.setAttribute('aria-hidden', 'true');

    setTimeout(() => {
      isClosed = false;
      isExploding = false;
      energy = 0;
      electronEls.forEach((item) => {
        item.angle = item.spec.baseAngle;
      });
      heroVisual.classList.remove('is-exploding', 'is-restoring');
      renderAtom();
    }, 680);
  }

  function tick(ts) {
    if (!isClosed) {
      rafId = null;
      lastTs = 0;
      return;
    }

    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    if (!isExploding) {
      if (isHovering) {
        // >10s continuous hover (~11.4s) to reach 100% and explode
        energy = Math.min(1, energy + dt * 0.088);
      } else {
        energy = Math.max(0, energy - dt * 0.16);
      }
    }

    // Slower starting speed & gradual acceleration, keeps spinning into explosion
    const angularSpeed = 0.38 + Math.pow(energy, 2.15) * 14.5;
    electronEls.forEach((item) => {
      item.angle += angularSpeed * item.spec.dir * dt;
    });

    if (atomCursorEl) {
      const gearDur = Math.max(0.28, 1.8 - energy * 1.48);
      atomCursorEl.style.setProperty('--gear-dur', `${gearDur.toFixed(2)}s`);
    }

    renderAtom();

    if (!isExploding && energy >= 1) {
      triggerExplosionAndRestore();
    }

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId !== null) return;
    lastTs = 0;
    rafId = requestAnimationFrame(tick);
  }

  winCloseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isClosed) return;
    preloadAtomCursor();
    isClosed = true;
    isExploding = false;
    isHovering = false;
    energy = 0;
    heroVisual.classList.remove('is-exploding', 'is-restoring');
    heroVisual.classList.add('is-closed');
    codeAtomStage?.setAttribute('aria-hidden', 'false');
    renderAtom();
    startLoop();
  });

  codeAtom.addEventListener('pointerenter', (e) => {
    if (!isClosed || isExploding) return;
    preloadAtomCursor();
    isHovering = true;
    updateAtomCursorPos(e);
    atomCursorEl?.classList.add('is-visible');
  });

  codeAtom.addEventListener('pointermove', (e) => {
    if (!isClosed || isExploding) return;
    updateAtomCursorPos(e);
  });

  codeAtom.addEventListener('pointerleave', () => {
    isHovering = false;
    hideAtomCursor();
  });
}

