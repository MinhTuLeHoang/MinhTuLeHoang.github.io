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
