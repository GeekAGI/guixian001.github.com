(function () {
  var root = document.documentElement;

  function setStorage(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  /* Theme Toggle */
  function syncThemeBtn() {
    var isDark = root.dataset.theme === 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(isDark));
    });
  }

  document.addEventListener('click', function (e) {
    var themeBtn = e.target.closest('[data-theme-toggle]');
    if (themeBtn) {
      var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
      root.dataset.theme = next;
      setStorage('pb-theme', next);
      syncThemeBtn();
      return;
    }

    var menuBtn = e.target.closest('[data-menu-toggle]');
    if (menuBtn) {
      var drawer = document.querySelector('[data-mobile-drawer]');
      if (drawer) {
        var open = drawer.classList.toggle('is-open');
        menuBtn.setAttribute('aria-expanded', String(open));
      }
      return;
    }

    var fontBtn = e.target.closest('[data-font-btn]');
    if (fontBtn) {
      var font = fontBtn.getAttribute('data-font-btn');
      if (font === 'sans' || font === 'serif') {
        root.dataset.readerFont = font;
        setStorage('pb-font', font);
        syncTunerButtons();
      }
      return;
    }

    var sizeBtn = e.target.closest('[data-size-btn]');
    if (sizeBtn) {
      var size = sizeBtn.getAttribute('data-size-btn');
      if (size === 'sm' || size === 'md' || size === 'lg') {
        root.dataset.readerSize = size;
        setStorage('pb-size', size);
        syncTunerButtons();
      }
      return;
    }

    var tocToggle = e.target.closest('[data-toc-toggle]');
    if (tocToggle) {
      var tocBox = tocToggle.closest('[data-toc]');
      if (tocBox) {
        var isOpen = tocBox.classList.toggle('is-open');
        tocToggle.setAttribute('aria-expanded', String(isOpen));
      }
      return;
    }

    var filterChip = e.target.closest('[data-archive-filter]');
    if (filterChip) {
      applyArchiveFilter(filterChip.getAttribute('data-archive-filter'));
      return;
    }

    var bookmarkChip = e.target.closest('[data-bookmark-filter]');
    if (bookmarkChip) {
      applyBookmarkFilter(bookmarkChip.getAttribute('data-bookmark-filter'));
      return;
    }
  });

  function syncTunerButtons() {
    var font = root.dataset.readerFont || 'sans';
    var size = root.dataset.readerSize || 'md';
    document.querySelectorAll('[data-font-btn]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-font-btn') === font);
    });
    document.querySelectorAll('[data-size-btn]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-size-btn') === size);
    });
  }

  /* Archive Category Filter */
  function applyArchiveFilter(cat) {
    document.querySelectorAll('[data-archive-filter]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-archive-filter') === cat);
    });
    var totalVisible = 0;
    document.querySelectorAll('[data-year-group]').forEach(function (group) {
      var visible = 0;
      group.querySelectorAll('[data-archive-item]').forEach(function (item) {
        var match = cat === 'all' || item.getAttribute('data-category') === cat;
        item.classList.toggle('is-hidden', !match);
        if (match) visible += 1;
      });
      var countEl = group.querySelector('[data-year-count]');
      if (countEl) countEl.textContent = '(' + visible + ' 篇)';
      group.classList.toggle('is-hidden', visible === 0);
      totalVisible += visible;
    });
    var emptyEl = document.querySelector('[data-archive-empty]');
    if (emptyEl) emptyEl.classList.toggle('is-hidden', totalVisible > 0);
  }

  /* Bookmark Category Filter */
  function applyBookmarkFilter(cat) {
    document.querySelectorAll('[data-bookmark-filter]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-bookmark-filter') === cat);
    });
    var visible = 0;
    document.querySelectorAll('[data-bookmark-item]').forEach(function (item) {
      var match = cat === 'all' || item.getAttribute('data-category') === cat;
      item.classList.toggle('is-hidden', !match);
      if (match) visible += 1;
    });
    var emptyEl = document.querySelector('[data-bookmark-empty]');
    if (emptyEl) emptyEl.classList.toggle('is-hidden', visible > 0);
  }

  /* Code Blocks: Language Badge & Copy Button */
  function enhanceCodeBlocks() {
    var body = document.getElementById('pb-article-body');
    if (!body) return;

    var targets = body.querySelectorAll('.highlight, pre');
    targets.forEach(function (el) {
      if (el.tagName === 'PRE' && el.closest('.highlight')) return;
      if (el.closest('.pb-code-block')) return;

      var codeEl = el.querySelector('code');
      if (!codeEl) return;

      var lang = '';
      var cls = (codeEl.className || '') + ' ' + (el.className || '');
      var m = cls.match(/language-([a-zA-Z0-9_+-]+)/);
      if (m) lang = m[1].toUpperCase();

      var wrapper = document.createElement('div');
      wrapper.className = 'pb-code-block';

      var head = document.createElement('div');
      head.className = 'pb-code-block__head';

      var langSpan = document.createElement('span');
      langSpan.textContent = lang || 'CODE';

      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'pb-code-block__copy';
      copyBtn.textContent = '复制';
      copyBtn.addEventListener('click', function () {
        var text = codeEl.innerText || codeEl.textContent || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            copyBtn.textContent = '已复制';
            setTimeout(function () { copyBtn.textContent = '复制'; }, 1600);
          }).catch(function () {});
        }
      });

      head.appendChild(langSpan);
      head.appendChild(copyBtn);
      el.parentNode.insertBefore(wrapper, el);
      wrapper.appendChild(head);
      wrapper.appendChild(el);
    });
  }

  /* Lightweight Image Lightbox */
  function initLightbox() {
    var body = document.getElementById('pb-article-body');
    var modal = document.getElementById('pb-lightbox');
    var modalImg = document.getElementById('pb-lightbox-img');
    if (!body || !modal || !modalImg) return;

    body.addEventListener('click', function (e) {
      var img = e.target.closest('img');
      if (!img) return;
      modalImg.src = img.currentSrc || img.src;
      modalImg.alt = img.alt || '';
      modal.hidden = false;
      modal.classList.add('is-open');
    });

    modal.addEventListener('click', function () {
      modal.classList.remove('is-open');
      modal.hidden = true;
      modalImg.src = '';
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) {
        modal.classList.remove('is-open');
        modal.hidden = true;
        modalImg.src = '';
      }
    });
  }

  /* Sticky Sidebar TOC: Scroll-Spy, Read Progress & Mobile Drawer */
  function initSideToc() {
    var aside = document.getElementById('pb-side-toc');
    var nav = aside ? aside.querySelector('[data-side-toc-nav]') : null;
    if (!aside || !nav) return;

    var links = Array.from(nav.querySelectorAll('a[href^="#"]'));
    var items = [];
    links.forEach(function (link) {
      var raw = link.getAttribute('href').slice(1);
      var id = raw;
      try { id = decodeURIComponent(raw); } catch (e) {}
      var target = document.getElementById(id) || document.getElementById(raw);
      if (target) items.push({ link: link, target: target });
    });

    var progressEl = aside.querySelector('[data-read-progress]');
    var articleBody = document.getElementById('pb-article-body');
    var drawerToggle = document.querySelector('[data-toc-drawer-toggle]');
    var drawerClose = aside.querySelector('[data-toc-drawer-close]');
    var topBtn = aside.querySelector('[data-scroll-top]');

    function setDrawer(open) {
      aside.classList.toggle('is-drawer-open', open);
      if (drawerToggle) drawerToggle.setAttribute('aria-expanded', String(open));
    }

    if (drawerToggle) {
      drawerToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        setDrawer(!aside.classList.contains('is-drawer-open'));
      });
    }

    if (drawerClose) {
      drawerClose.addEventListener('click', function () { setDrawer(false); });
    }

    if (topBtn) {
      topBtn.addEventListener('click', function () {
        setDrawer(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    function getScrollOffset() {
      var header = document.querySelector('.pb-header');
      var tuner = document.querySelector('.pb-tuner');
      var h = header ? header.offsetHeight : 64;
      var t = tuner ? tuner.offsetHeight + 10 : 0;
      return h + t + 18;
    }

    function bindSmoothTocClicks(container) {
      if (!container) return;
      container.addEventListener('click', function (e) {
        var link = e.target.closest('a[href^="#"]');
        if (!link) return;
        var raw = link.getAttribute('href').slice(1);
        var id = raw;
        try { id = decodeURIComponent(raw); } catch (err) {}
        var target = document.getElementById(id) || document.getElementById(raw);
        if (!target) return;
        e.preventDefault();
        setDrawer(false);
        var top = target.getBoundingClientRect().top + window.scrollY - getScrollOffset();
        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        if (history && history.replaceState) {
          try { history.replaceState(null, '', '#' + raw); } catch (err) {}
        }
      });
    }

    bindSmoothTocClicks(nav);
    bindSmoothTocClicks(document.querySelector('.pb-toc__body'));

    document.addEventListener('click', function (e) {
      if (aside.classList.contains('is-drawer-open') && !aside.contains(e.target) && !e.target.closest('[data-toc-drawer-toggle]')) {
        setDrawer(false);
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && aside.classList.contains('is-drawer-open')) {
        setDrawer(false);
      }
    });

    function updateSpy() {
      if (items.length) {
        var active = items[0];
        var atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8;
        if (atBottom) {
          active = items[items.length - 1];
        } else {
          for (var i = 0; i < items.length; i++) {
            if (items[i].target.getBoundingClientRect().top <= 148) {
              active = items[i];
            } else {
              break;
            }
          }
        }
        items.forEach(function (it) {
          it.link.classList.toggle('is-active', it === active);
        });
        if (active && active.link && nav.scrollHeight > nav.clientHeight) {
          var linkTop = active.link.offsetTop;
          var linkBottom = linkTop + active.link.offsetHeight;
          if (linkTop < nav.scrollTop || linkBottom > nav.scrollTop + nav.clientHeight) {
            nav.scrollTop = Math.max(0, linkTop - nav.clientHeight / 2);
          }
        }
      }

      if (progressEl && articleBody) {
        var rect = articleBody.getBoundingClientRect();
        var total = Math.max(1, articleBody.offsetHeight - window.innerHeight * 0.45);
        var passed = Math.min(total, Math.max(0, 148 - rect.top));
        var pct = Math.round((passed / total) * 100);
        progressEl.textContent = pct + '%';
      }
    }

    var ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        updateSpy();
        ticking = false;
      });
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    updateSpy();
  }

  document.addEventListener('DOMContentLoaded', function () {
    syncThemeBtn();
    syncTunerButtons();
    enhanceCodeBlocks();
    initLightbox();
    initSideToc();
  });
})();
