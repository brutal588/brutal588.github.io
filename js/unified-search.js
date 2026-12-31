(function () {
  'use strict';

  var INDEX_URL = (window.CONFIG && window.CONFIG.root ? window.CONFIG.root : '/') + 'search-index.json';
  var cache = null;
  var loading = false;
  var modal = null;
  var input = null;
  var resultsBox = null;
  var statusEl = null;
  var scope = 'all';
  var activeIndex = -1;
  var lastFocus = null;

  function escapeHTML(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function highlight(text, terms) {
    var safe = escapeHTML(text);
    if (!terms.length) return safe;
    terms.forEach(function (term) {
      if (!term) return;
      var escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      safe = safe.replace(new RegExp('(' + escaped + ')', 'gi'), '<mark class="reader-search-mark">$1</mark>');
    });
    return safe;
  }

  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement('div');
    modal.className = 'reader-search-backdrop';
    modal.setAttribute('hidden', '');
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Site search');
    modal.innerHTML =
      '<div class="reader-search-dialog">' +
        '<div class="reader-search-bar">' +
          '<svg class="reader-search-svg" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="7" cy="7" r="4.8"/><path d="M10.8 10.8 14 14" stroke-linecap="round"/></svg>' +
          '<input class="reader-search-field" type="search" autocomplete="off" spellcheck="false" placeholder="Search articles, GRAG characters, gallery tags…" aria-label="Search site" />' +
          '<button class="reader-search-dismiss" type="button" aria-label="Close search">ESC</button>' +
        '</div>' +
        '<div class="reader-search-scopes" role="tablist" aria-label="Search scope">' +
          '<button type="button" class="reader-scope-btn is-active" data-scope="all" aria-selected="true">All</button>' +
          '<button type="button" class="reader-scope-btn" data-scope="post" aria-selected="false">Articles</button>' +
          '<button type="button" class="reader-scope-btn" data-scope="character" aria-selected="false">GRAG</button>' +
          '<button type="button" class="reader-scope-btn" data-scope="gallery" aria-selected="false">Gallery</button>' +
        '</div>' +
        '<div class="reader-search-results" role="listbox"></div>' +
        '<div class="reader-search-foot">' +
          '<span class="reader-search-status">Ready</span>' +
          '<span class="reader-search-keys">↑↓ Navigate · ↵ Open · ESC Close</span>' +
        '</div>' +
      '</div>';

    document.body.appendChild(modal);
    input = modal.querySelector('.reader-search-field');
    resultsBox = modal.querySelector('.reader-search-results');
    statusEl = modal.querySelector('.reader-search-status');

    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });
    modal.querySelector('.reader-search-dismiss').addEventListener('click', closeModal);
    modal.querySelectorAll('.reader-scope-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        scope = btn.getAttribute('data-scope') || 'all';
        modal.querySelectorAll('.reader-scope-btn').forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        renderResults();
        input.focus();
      });
    });

    input.addEventListener('input', function () {
      activeIndex = -1;
      renderResults();
    });

    input.addEventListener('keydown', function (e) {
      var links = resultsBox.querySelectorAll('a.reader-search-item');
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!links.length) return;
        activeIndex = (activeIndex + 1) % links.length;
        syncActive(links);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!links.length) return;
        activeIndex = activeIndex <= 0 ? links.length - 1 : activeIndex - 1;
        syncActive(links);
      } else if (e.key === 'Enter' && activeIndex >= 0 && links[activeIndex]) {
        e.preventDefault();
        window.location.href = links[activeIndex].getAttribute('href');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeModal();
      }
    });

    return modal;
  }

  function syncActive(links) {
    links.forEach(function (link, idx) {
      var on = idx === activeIndex;
      link.classList.toggle('is-focused', on);
      if (on && link.scrollIntoView) link.scrollIntoView({ block: 'nearest' });
    });
  }

  function scoreItem(item, terms) {
    var title = (item.title || '').toLowerCase();
    var meta = (item.meta || '').toLowerCase();
    var kw = (item.kw || '').toLowerCase();
    var snippet = (item.snippet || '').toLowerCase();
    var total = 0;
    for (var i = 0; i < terms.length; i++) {
      var term = terms[i];
      var hit = 0;
      if (title.indexOf(term) !== -1) hit += 10;
      if (meta.indexOf(term) !== -1) hit += 4;
      if (snippet.indexOf(term) !== -1) hit += 3;
      if (kw.indexOf(term) !== -1) hit += 1;
      if (hit === 0) return 0;
      total += hit;
    }
    if (item.t === 'character') total += 2;
    return total;
  }

  function renderResults() {
    if (!resultsBox) return;
    if (!cache) {
      resultsBox.innerHTML = '<div class="reader-search-empty">Loading index…</div>';
      statusEl.textContent = 'Loading…';
      return;
    }
    var raw = (input.value || '').trim();
    var terms = raw ? raw.toLowerCase().split(/\s+/).filter(Boolean) : [];
    var pool = cache.filter(function (item) {
      return scope === 'all' || item.t === scope;
    });

    var matches;
    if (!terms.length) {
      matches = pool.slice(0, 12);
    } else {
      matches = [];
      for (var i = 0; i < pool.length; i++) {
        var s = scoreItem(pool[i], terms);
        if (s > 0) matches.push({ item: pool[i], score: s });
      }
      matches.sort(function (a, b) { return b.score - a.score; });
      matches = matches.slice(0, 24).map(function (m) { return m.item; });
    }

    if (!matches.length) {
      resultsBox.innerHTML = '<div class="reader-search-empty">No matching results.</div>';
      statusEl.textContent = '0 results';
      return;
    }

    statusEl.textContent = terms.length
      ? matches.length + (matches.length === 1 ? ' result' : ' results')
      : 'Showing ' + matches.length + ' of ' + pool.length + ' entries';

    resultsBox.innerHTML = matches.map(function (item) {
      return '<a class="reader-search-item" role="option" href="' + escapeHTML(item.url) + '">' +
        '<div class="reader-search-item-top">' +
          '<span class="reader-search-badge">' + escapeHTML(item.badge) + '</span>' +
          '<span class="reader-search-title">' + highlight(item.title, terms) + '</span>' +
        '</div>' +
        (item.snippet ? '<p class="reader-search-snippet">' + highlight(item.snippet, terms) + '</p>' : '') +
        (item.meta ? '<p class="reader-search-meta">' + escapeHTML(item.meta) + '</p>' : '') +
      '</a>';
    }).join('');
  }

  function loadIndex() {
    if (cache || loading) return;
    loading = true;
    fetch(INDEX_URL)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        cache = Array.isArray(data) ? data : [];
        loading = false;
        renderResults();
      })
      .catch(function () {
        loading = false;
        if (resultsBox) resultsBox.innerHTML = '<div class="reader-search-empty">Search index failed to load.</div>';
        if (statusEl) statusEl.textContent = 'Error';
      });
  }

  function openModal() {
    ensureModal();
    lastFocus = document.activeElement;
    modal.removeAttribute('hidden');
    document.body.classList.add('reader-search-open');
    loadIndex();
    renderResults();
    setTimeout(function () {
      if (input) { input.focus(); input.select(); }
    }, 20);
  }

  function closeModal() {
    if (!modal || modal.hasAttribute('hidden')) return;
    modal.setAttribute('hidden', '');
    document.body.classList.remove('reader-search-open');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('.reader-masthead-search, [data-reader-search-open]')) {
      e.preventDefault();
      openModal();
    }
  });

  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (modal && !modal.hasAttribute('hidden')) closeModal();
      else openModal();
      return;
    }
    if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      var tag = (e.target && e.target.tagName || '').toLowerCase();
      if (tag !== 'input' && tag !== 'textarea' && !e.target.isContentEditable) {
        e.preventDefault();
        openModal();
      }
    }
  });
}());
