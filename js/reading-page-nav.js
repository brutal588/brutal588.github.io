(function () {
  'use strict';

  var docEl = document.documentElement;
  var body = document.body;
  if (!body || !body.classList.contains('reading-page-trial')) return;

  /* 1. Dropdown Navigation */
  var nav = document.querySelector('body.reading-page-trial .site-nav');
  if (nav) {
    var disclosures = Array.prototype.slice.call(nav.querySelectorAll('.reader-nav-dropdown'));
    var closeAll = function (except) {
      disclosures.forEach(function (details) {
        if (details !== except) details.open = false;
      });
    };
    disclosures.forEach(function (details) {
      details.addEventListener('toggle', function () {
        if (details.open) closeAll(details);
      });
    });
    document.addEventListener('click', function (event) {
      if (!nav.contains(event.target) || event.target.closest('a, .popup-trigger')) closeAll();
    });
    document.addEventListener('focusin', function (event) {
      if (!nav.contains(event.target)) closeAll();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape') return;
      var opened = disclosures.filter(function (details) { return details.open; });
      if (!opened.length) return;
      closeAll();
      var summary = opened[0].querySelector('summary');
      if (summary) summary.focus();
      event.preventDefault();
    });
  }

  /* 2. Theme Toggle (Warm Paper Light <-> Dark Mode) + Giscus Sync */
  function syncGiscusTheme(theme) {
    var iframe = document.querySelector('iframe.giscus-frame');
    if (!iframe || !iframe.contentWindow) return;
    iframe.contentWindow.postMessage(
      { giscus: { setConfig: { theme: theme === 'dark' ? 'dark_dimmed' : 'light' } } },
      'https://giscus.app'
    );
  }

  function applyTheme(theme, persist) {
    var resolved = theme === 'dark' ? 'dark' : 'light';
    docEl.setAttribute('data-theme', resolved);
    if (persist) {
      try { localStorage.setItem('kennel-theme', resolved); } catch (e) {}
    }
    var toggles = document.querySelectorAll('[data-reader-theme-toggle]');
    toggles.forEach(function (btn) {
      var isDark = resolved === 'dark';
      btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      var icon = btn.querySelector('.reader-theme-icon');
      var text = btn.querySelector('.reader-theme-text');
      if (icon) icon.textContent = isDark ? '☀' : '☾';
      if (text) text.textContent = isDark ? 'Light' : 'Dark';
    });
    syncGiscusTheme(resolved);
  }

  var initialTheme = docEl.getAttribute('data-theme') ||
    (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme(initialTheme, false);

  document.querySelectorAll('[data-reader-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = docEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next, true);
    });
  });

  if (window.matchMedia) {
    var mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    var onSystemThemeChange = function (e) {
      var saved = null;
      try { saved = localStorage.getItem('kennel-theme'); } catch (err) {}
      if (!saved) applyTheme(e.matches ? 'dark' : 'light', false);
    };
    if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', onSystemThemeChange);
  }

  /* 3. Lazy Click-to-Expand NetEase Cloud Music */
  document.querySelectorAll('details[data-lazy-music]').forEach(function (details) {
    var actionLabel = details.querySelector('.reader-music-action');
    details.addEventListener('toggle', function () {
      if (actionLabel) {
        actionLabel.textContent = details.open ? 'Hide' : 'Play';
      }
      if (!details.open) return;
      var iframe = details.querySelector('iframe[data-src]');
      if (iframe && !iframe.getAttribute('src')) {
        iframe.setAttribute('src', iframe.getAttribute('data-src'));
      }
    });
  });

  /* 4. Top Reading Progress Bar + TOC Scroll-Spy */
  var progressWrap = document.querySelector('.reader-progress');
  var progressBar = progressWrap ? progressWrap.querySelector('.reader-progress-bar') : null;
  var articleEl = document.querySelector('.content.post article.post-block') || document.querySelector('article.post-block');
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.reader-desktop-toc a[data-toc-target], .reader-mobile-toc a[data-toc-target]'));
  var desktopTocScroll = document.querySelector('.reader-desktop-toc .reader-toc-scroll');

  var headings = [];
  if (tocLinks.length) {
    var seenIds = {};
    tocLinks.forEach(function (link) {
      var id = link.getAttribute('data-toc-target');
      if (!id || seenIds[id]) return;
      seenIds[id] = true;
      var el = document.getElementById(id);
      if (el) headings.push({ id: id, el: el });
    });
  }

  var activeHeadingId = '';
  function setActiveHeading(id) {
    if (!id || id === activeHeadingId) return;
    activeHeadingId = id;
    var activeDesktopLink = null;
    tocLinks.forEach(function (link) {
      var match = link.getAttribute('data-toc-target') === id;
      link.classList.toggle('is-active', match);
      if (match) {
        link.setAttribute('aria-current', 'location');
        if (!activeDesktopLink && link.closest('.reader-desktop-toc')) {
          activeDesktopLink = link;
        }
      } else {
        link.removeAttribute('aria-current');
      }
    });
    if (activeDesktopLink && desktopTocScroll) {
      var containerRect = desktopTocScroll.getBoundingClientRect();
      var linkRect = activeDesktopLink.getBoundingClientRect();
      if (linkRect.top < containerRect.top + 16 || linkRect.bottom > containerRect.bottom - 16) {
        desktopTocScroll.scrollTo({
          top: activeDesktopLink.offsetTop - desktopTocScroll.clientHeight * 0.35,
          behavior: 'smooth'
        });
      }
    }
  }

  var ticking = false;
  function updateReadingState() {
    ticking = false;
    if (progressBar && articleEl) {
      var rect = articleEl.getBoundingClientRect();
      var scrollTop = window.scrollY || window.pageYOffset || 0;
      var articleTop = rect.top + scrollTop;
      var articleHeight = Math.max(1, articleEl.offsetHeight - window.innerHeight * 0.65);
      var ratio = Math.min(1, Math.max(0, (scrollTop - articleTop + 80) / articleHeight));
      var pct = Math.round(ratio * 100);
      progressBar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
      progressWrap.setAttribute('aria-valuenow', String(pct));
    }

    if (headings.length) {
      var threshold = 110;
      var currentId = headings[0].id;
      for (var i = 0; i < headings.length; i++) {
        if (headings[i].el.getBoundingClientRect().top <= threshold) {
          currentId = headings[i].id;
        } else {
          break;
        }
      }
      if ((window.innerHeight + (window.scrollY || window.pageYOffset || 0)) >= document.documentElement.scrollHeight - 24) {
        currentId = headings[headings.length - 1].id;
      }
      setActiveHeading(currentId);
    }
  }

  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateReadingState);
    }
  }

  if (progressBar || headings.length) {
    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate, { passive: true });
    updateReadingState();
  }

  /* 5. Copy Article Link Button */
  document.querySelectorAll('[data-reader-copy-link]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var href = window.location.href;
      var finish = function () {
        var prev = btn.textContent;
        btn.textContent = '✓ Copied';
        btn.classList.add('is-copied');
        setTimeout(function () {
          btn.textContent = prev || 'Copy link';
          btn.classList.remove('is-copied');
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(href).then(finish, function () {
          finish();
        });
      } else {
        var ta = document.createElement('textarea');
        ta.value = href;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
        finish();
      }
    });
  });

  /* 6. Static /words/ Tag Filter */
  var wordsShell = document.querySelector('[data-words-static]');
  if (wordsShell) {
    var filterBtns = Array.prototype.slice.call(wordsShell.querySelectorAll('.words-filter-btn'));
    var yearBands = Array.prototype.slice.call(wordsShell.querySelectorAll('.words-year-band'));
    filterBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var tag = btn.getAttribute('data-words-tag') || 'all';
        filterBtns.forEach(function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        yearBands.forEach(function (band) {
          var entries = Array.prototype.slice.call(band.querySelectorAll('.words-entry'));
          var visible = 0;
          entries.forEach(function (entry) {
            var show = tag === 'all' || entry.getAttribute('data-words-tag') === tag;
            if (show) {
              entry.removeAttribute('hidden');
              visible += 1;
            } else {
              entry.setAttribute('hidden', '');
            }
          });
          var countEl = band.querySelector('[data-words-count]');
          if (countEl) countEl.textContent = visible + (visible === 1 ? ' note' : ' notes');
          if (visible > 0) band.removeAttribute('hidden');
          else band.setAttribute('hidden', '');
        });
      });
    });
  }
}());
