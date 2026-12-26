import { fuzzySearch } from './fuzzy-search.js';

/**
 * Shared Command Palette (<dialog> + ⌘ + K / Ctrl + K + Fuzzy Search)
 * Single component reused across the portfolio homepage and all blog pages.
 *
 * @param {object} options
 * @param {Array<{label: string, meta?: string, keywords?: string, href?: string, action?: string, email?: string, external?: boolean}>} options.items
 * @param {() => Promise<Array>} [options.loadExtraItems]  Optional lazy loader (e.g. blog posts index JSON)
 * @param {string} [options.openButtonId]
 * @param {string} [options.placeholder]
 * @param {object} [options.handlers]  Custom action handlers ({ onTheme, onCopyEmail })
 */
export function initCommandPalette({
  items = [],
  loadExtraItems,
  openButtonId = 'cmd-open-btn',
  placeholder = 'Jump to section, search posts, toggle theme...',
  handlers = {},
} = {}) {
  const openBtn = document.getElementById(openButtonId);

  // Mount shared <dialog> once so individual HTML pages never duplicate markup
  let dialog = document.getElementById('cmd-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'cmd-dialog';
    dialog.className = 'cmd-dialog';
    dialog.setAttribute('aria-label', 'Quick command palette');
    dialog.innerHTML = `
      <div class="cmd-search-wrap">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7"></circle>
          <path d="m20 20-3.5-3.5"></path>
        </svg>
        <input id="cmd-input" class="cmd-input" type="search" placeholder="${placeholder}" autocomplete="off" />
      </div>
      <ul class="cmd-list" role="listbox">
        <li id="cmd-empty" class="cmd-empty" hidden>
          <strong>No matching commands</strong>
          <span>No results for <code id="cmd-empty-query"></code>. Try another keyword.</span>
        </li>
      </ul>
      <div class="cmd-foot">
        <span>↑↓ Navigate · Enter Open · Esc Close</span>
        <span>⌘ + K / Ctrl + K</span>
      </div>
    `;
    document.body.appendChild(dialog);
  }

  const cmdInput = dialog.querySelector('#cmd-input');
  const cmdList = dialog.querySelector('.cmd-list');
  const cmdEmpty = dialog.querySelector('#cmd-empty');
  const cmdEmptyQuery = dialog.querySelector('#cmd-empty-query');

  let entries = [];
  let visibleButtons = [];
  let activeIndex = -1;
  let extrasLoaded = false;
  let extrasLoading = false;

  function createEntry(item, order) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.className = 'cmd-item';
    btn.type = 'button';

    const labelSpan = document.createElement('span');
    labelSpan.textContent = item.label || '';
    btn.appendChild(labelSpan);

    if (item.meta) {
      const metaSmall = document.createElement('small');
      metaSmall.textContent = item.meta;
      btn.appendChild(metaSmall);
    }

    btn.addEventListener('click', () => {
      closePalette();
      if (item.action === 'theme') {
        handlers.onTheme?.();
      } else if (item.action === 'copy-email') {
        handlers.onCopyEmail?.(item.email || 'minhtulehoang1302@gmail.com');
      } else if (item.href?.startsWith('#')) {
        document.querySelector(item.href)?.scrollIntoView({ behavior: 'smooth' });
      } else if (item.href && item.external) {
        window.open(item.href, '_blank', 'noopener,noreferrer');
      } else if (item.href) {
        window.location.href = item.href;
      }
    });

    li.appendChild(btn);
    return {
      btn,
      li,
      label: item.label || '',
      meta: item.meta || '',
      keywords: item.keywords || '',
      order,
    };
  }

  function setEntries(allItems) {
    entries.forEach((entry) => entry.li.remove());
    entries = allItems.map((item, order) => createEntry(item, order));
    entries.forEach((entry) => cmdList.insertBefore(entry.li, cmdEmpty));
  }

  function syncActiveItem({ scroll = false } = {}) {
    entries.forEach(({ btn }) => {
      const isAct = visibleButtons[activeIndex] === btn;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    if (scroll && activeIndex >= 0 && visibleButtons[activeIndex]) {
      visibleButtons[activeIndex].scrollIntoView({ block: 'nearest' });
    }
  }

  function filterCommands(query) {
    const trimmed = query.trim();
    const ranked = fuzzySearch(entries, trimmed);
    const matchedSet = new Set(ranked.map((r) => r.item));

    visibleButtons = ranked.map((r) => r.item.btn);

    ranked.forEach(({ item }) => {
      item.li.hidden = false;
      cmdList.appendChild(item.li);
    });
    entries.forEach((entry) => {
      if (!matchedSet.has(entry)) {
        entry.li.hidden = true;
      }
    });
    if (cmdEmpty) cmdList.appendChild(cmdEmpty);

    const hasResults = visibleButtons.length > 0;
    if (cmdEmpty) {
      cmdEmpty.hidden = hasResults;
      if (!hasResults && cmdEmptyQuery) {
        cmdEmptyQuery.textContent = trimmed;
      }
    }

    activeIndex = hasResults ? 0 : -1;
    syncActiveItem({ scroll: false });
  }

  async function ensureExtras() {
    if (!loadExtraItems || extrasLoaded || extrasLoading) return;
    extrasLoading = true;
    try {
      const extra = await loadExtraItems();
      if (Array.isArray(extra) && extra.length > 0) {
        setEntries([...extra, ...items]);
        filterCommands(cmdInput?.value || '');
      }
      extrasLoaded = true;
    } catch {
      // Ignore fetch errors cleanly so base commands remain usable
    } finally {
      extrasLoading = false;
    }
  }

  function openPalette() {
    if (!dialog.open) dialog.showModal();
    if (cmdInput) {
      cmdInput.value = '';
      filterCommands('');
      requestAnimationFrame(() => cmdInput.focus());
    }
    ensureExtras();
  }

  function closePalette() {
    if (dialog.open) dialog.close();
  }

  // Initialize base items immediately
  setEntries(items);
  filterCommands('');

  openBtn?.addEventListener('click', openPalette);

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) closePalette();
  });

  cmdInput?.addEventListener('input', (e) => {
    filterCommands(e.target.value);
  });

  cmdInput?.addEventListener('keydown', (e) => {
    if (visibleButtons.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % visibleButtons.length;
      syncActiveItem({ scroll: true });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + visibleButtons.length) % visibleButtons.length;
      syncActiveItem({ scroll: true });
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      visibleButtons[activeIndex].click();
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (dialog.open) closePalette();
      else openPalette();
    }
  });

  return { open: openPalette, close: closePalette };
}
