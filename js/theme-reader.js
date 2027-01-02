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

  /* Reading Progress Bar, History Store, Resume Ribbon & Homepage Card */
  var HISTORY_KEY = 'pb-reading-history';
  var MAX_HISTORY = 20;

  function clampNum(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function loadHistory() {
    try {
      var raw = localStorage.getItem(HISTORY_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveHistory(list) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY)));
    } catch (e) {}
  }

  function sanitizeLocalUrl(u) {
    var s = String(u || '').trim();
    if (!s) return '';
    if (s.charAt(0) === '/' && s.charAt(1) !== '/') return s;
    try {
      var parsed = new URL(s, window.location.origin);
      if (parsed.origin === window.location.origin) {
        return parsed.pathname;
      }
    } catch (e) {}
    return '';
  }

  function upsertHistory(entry) {
    var cleanUrl = sanitizeLocalUrl(entry && entry.url);
    if (!cleanUrl || !entry.title) return;
    var pct = clampNum(Math.round(Number(entry.pct) || 0), 0, 100);
    if (pct < 5) return;

    var list = loadHistory().filter(function (item) {
      return item && sanitizeLocalUrl(item.url) !== cleanUrl;
    });
    list.unshift({
      url: cleanUrl,
      title: String(entry.title),
      category: String(entry.category || ''),
      vol: String(entry.vol || ''),
      pct: pct,
      finished: pct >= 96,
      updatedAt: Date.now()
    });
    saveHistory(list);
  }

  function removeHistory(url) {
    var target = sanitizeLocalUrl(url);
    var list = loadHistory().filter(function (item) {
      return item && sanitizeLocalUrl(item.url) !== target;
    });
    saveHistory(list);
  }

  function renderContinueCard(container) {
    var list = loadHistory();
    var item = null;
    for (var i = 0; i < list.length; i++) {
      var cur = list[i];
      if (cur && !cur.finished && cur.pct >= 5 && cur.title && sanitizeLocalUrl(cur.url)) {
        item = cur;
        break;
      }
    }
    if (!item) {
      container.hidden = true;
      return;
    }

    var url = sanitizeLocalUrl(item.url);
    var pct = clampNum(Math.round(Number(item.pct) || 0), 0, 100);
    container.innerHTML = '';

    var main = document.createElement('div');
    main.className = 'pb-continue-card__main';

    var meta = document.createElement('div');
    meta.className = 'pb-continue-card__eyebrow';
    var label = document.createElement('span');
    label.textContent = '✦ 继续上次阅读';
    meta.appendChild(label);
    if (item.category) {
      var pill = document.createElement('span');
      pill.className = 'pb-cat-pill';
      pill.textContent = item.vol ? (item.vol + ' · ' + item.category) : item.category;
      meta.appendChild(pill);
    }

    var title = document.createElement('div');
    title.className = 'pb-continue-card__title';
    title.textContent = item.title;

    var progressRow = document.createElement('div');
    progressRow.className = 'pb-continue-card__progress';
    var track = document.createElement('div');
    track.className = 'pb-continue-card__track';
    var fill = document.createElement('span');
    fill.className = 'pb-continue-card__fill';
    fill.style.width = pct + '%';
    track.appendChild(fill);
    var pctText = document.createElement('span');
    pctText.className = 'pb-continue-card__pct';
    pctText.textContent = '已读 ' + pct + '%';
    progressRow.appendChild(track);
    progressRow.appendChild(pctText);

    main.appendChild(meta);
    main.appendChild(title);
    main.appendChild(progressRow);

    var actions = document.createElement('div');
    actions.className = 'pb-continue-card__actions';

    var resumeLink = document.createElement('a');
    resumeLink.className = 'pb-continue-card__btn pb-continue-card__btn--primary';
    resumeLink.href = url + '?resume=1';
    resumeLink.textContent = '继续阅读 →';

    var scrollLink = document.createElement('a');
    scrollLink.className = 'pb-continue-card__btn';
    scrollLink.href = url + '?autoscroll=1&resume=1';
    scrollLink.textContent = '滚动续读';

    var dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'pb-continue-card__dismiss';
    dismissBtn.setAttribute('aria-label', '关闭继续阅读提示');
    dismissBtn.textContent = '×';
    dismissBtn.addEventListener('click', function () {
      removeHistory(url);
      container.hidden = true;
    });

    actions.appendChild(resumeLink);
    actions.appendChild(scrollLink);
    actions.appendChild(dismissBtn);

    container.appendChild(main);
    container.appendChild(actions);
    container.hidden = false;
  }

  function initReadingProgress() {
    var continueCard = document.getElementById('pb-continue-card');
    if (continueCard) {
      renderContinueCard(continueCard);
    }

    var bodyEl = document.getElementById('pb-article-body');
    var dataEl = document.getElementById('pb-article-data');
    var barFill = document.querySelector('[data-read-bar-fill]');
    var ribbon = document.getElementById('pb-resume-ribbon');
    if (!bodyEl || !dataEl) return;

    var article = {};
    try {
      article = JSON.parse(dataEl.textContent || '{}');
      if (typeof article === 'string') article = JSON.parse(article);
    } catch (e) {
      return;
    }

    var articleKey = sanitizeLocalUrl(article.relUrl || article.url || window.location.pathname) || window.location.pathname;

    function getArticleProgressPct() {
      var rect = bodyEl.getBoundingClientRect();
      var total = Math.max(1, bodyEl.offsetHeight - window.innerHeight * 0.45);
      var passed = Math.min(total, Math.max(0, 148 - rect.top));
      return clampNum(Math.round((passed / total) * 100), 0, 100);
    }

    function saveArticlePct(pct) {
      upsertHistory({
        url: articleKey,
        title: article.title || document.title,
        category: article.category || '',
        vol: article.vol || '',
        pct: pct
      });
    }

    function getSavedForCurrent() {
      var list = loadHistory();
      for (var i = 0; i < list.length; i++) {
        if (list[i] && sanitizeLocalUrl(list[i].url) === articleKey) {
          return list[i];
        }
      }
      return null;
    }

    function scrollToPct(pct, instant) {
      var total = Math.max(1, bodyEl.offsetHeight - window.innerHeight * 0.45);
      var bodyTop = bodyEl.getBoundingClientRect().top + window.scrollY;
      var targetY = Math.max(0, bodyTop + (clampNum(Number(pct) || 0, 0, 100) / 100) * total - 148);
      if (instant) {
        var hadAuto = root.classList.contains('is-auto-scrolling');
        root.classList.add('is-auto-scrolling');
        window.scrollTo(0, targetY);
        if (!hadAuto) root.classList.remove('is-auto-scrolling');
      } else {
        window.scrollTo({ top: targetY, behavior: 'smooth' });
      }
    }

    window.PBReadingProgress = {
      save: saveArticlePct,
      getSaved: getSavedForCurrent,
      scrollToPct: scrollToPct
    };

    var saveTimer = null;
    function scheduleSave(pct) {
      if (pct < 5 || saveTimer) return;
      saveTimer = setTimeout(function () {
        saveTimer = null;
        if (!root.classList.contains('is-scroll-stage-open')) {
          saveArticlePct(getArticleProgressPct());
        }
      }, 900);
    }

    var barTicking = false;
    function updateBar() {
      var pct = getArticleProgressPct();
      if (barFill) {
        barFill.style.width = pct + '%';
      }
      if (!root.classList.contains('is-scroll-stage-open')) {
        scheduleSave(pct);
      }
    }

    function onScrollBar() {
      if (barTicking) return;
      barTicking = true;
      requestAnimationFrame(function () {
        updateBar();
        barTicking = false;
      });
    }

    window.addEventListener('scroll', onScrollBar, { passive: true });
    window.addEventListener('resize', onScrollBar, { passive: true });

    function flushSave() {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      if (!root.classList.contains('is-scroll-stage-open')) {
        saveArticlePct(getArticleProgressPct());
      }
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) flushSave();
    });
    window.addEventListener('pagehide', flushSave);

    /* Capture existing saved record before initial bar/scroll updates */
    var saved = getSavedForCurrent();
    var params = new URLSearchParams(window.location.search || '');
    var wantsResume = params.get('resume') === '1';
    var wantsAutoScroll = params.get('autoscroll') === '1';

    updateBar();

    if (wantsResume && !wantsAutoScroll && saved && !saved.finished && saved.pct >= 8) {
      params.delete('resume');
      if (history && history.replaceState) {
        var nextQs = params.toString();
        try {
          history.replaceState(null, '', window.location.pathname + (nextQs ? '?' + nextQs : '') + window.location.hash);
        } catch (e) {}
      }
      requestAnimationFrame(function () {
        scrollToPct(saved.pct, true);
        updateBar();
      });
    } else if (!wantsAutoScroll && !window.location.hash && ribbon && saved && !saved.finished && saved.pct >= 8) {
      ribbon.innerHTML = '';

      var textWrap = document.createElement('div');
      textWrap.className = 'pb-resume-ribbon__info';
      var star = document.createElement('span');
      star.className = 'pb-resume-ribbon__star';
      star.textContent = '✦';
      var msg = document.createElement('span');
      msg.textContent = '上次读到 ' + saved.pct + '%';
      textWrap.appendChild(star);
      textWrap.appendChild(msg);

      var btns = document.createElement('div');
      btns.className = 'pb-resume-ribbon__actions';

      var jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'pb-resume-ribbon__btn pb-resume-ribbon__btn--primary';
      jumpBtn.textContent = '回到上次位置';
      jumpBtn.addEventListener('click', function () {
        ribbon.hidden = true;
        scrollToPct(saved.pct, false);
      });

      var rollBtn = document.createElement('button');
      rollBtn.type = 'button';
      rollBtn.className = 'pb-resume-ribbon__btn';
      rollBtn.textContent = '从此处滚动阅读';
      rollBtn.addEventListener('click', function () {
        ribbon.hidden = true;
        if (window.PBScrollReader && typeof window.PBScrollReader.openAtRatio === 'function') {
          window.PBScrollReader.openAtRatio(saved.pct / 100);
        }
      });

      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'pb-resume-ribbon__close';
      closeBtn.setAttribute('aria-label', '关闭续读提示');
      closeBtn.textContent = '×';
      closeBtn.addEventListener('click', function () {
        ribbon.hidden = true;
      });

      btns.appendChild(jumpBtn);
      btns.appendChild(rollBtn);
      btns.appendChild(closeBtn);

      ribbon.appendChild(textWrap);
      ribbon.appendChild(btns);
      ribbon.hidden = false;
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    syncThemeBtn();
    syncTunerButtons();
    enhanceCodeBlocks();
    initLightbox();
    initSideToc();
    initReadingProgress();
  });
})();
