(function () {
  var bodyEl = document.getElementById('pb-article-body');
  var sheetEl = document.querySelector('.pb-article-sheet');
  var stage = document.getElementById('pb-scroll-stage');
  var bar = document.getElementById('pb-scroll-bar');
  var toggleBtn = document.querySelector('[data-scroll-toggle]');
  if (!bodyEl || !stage || !bar || !toggleBtn) return;

  var root = document.documentElement;
  var btnLabel = toggleBtn.querySelector('[data-scroll-btn-label]');
  var viewport = stage.querySelector('[data-scroll-viewport]');
  var stageBody = stage.querySelector('[data-scroll-stage-body]');
  var toastEl = document.querySelector('[data-scroll-toast]');
  var restartBtn = stage.querySelector('[data-scroll-restart]');
  var chromeEls = stage.querySelectorAll('[data-scroll-chrome]');
  var chapterEl = stage.querySelector('[data-scroll-chapter]');
  var helpToggleBtn = stage.querySelector('[data-scroll-help-toggle]');
  var helpPopover = document.getElementById('pb-scroll-help-popover');
  var tocToggleBtn = stage.querySelector('[data-scroll-toc-toggle]');
  var tocPopover = document.getElementById('pb-scroll-toc-popover');
  var tocCountEl = stage.querySelector('[data-scroll-toc-count]');
  var tocListEl = stage.querySelector('[data-scroll-toc-list]');
  var ticksEl = stage.querySelector('[data-scroll-ticks]');

  var playBtns = [stage.querySelector('[data-scroll-play]'), bar.querySelector('[data-scroll-play]')].filter(Boolean);
  var slowerBtns = [stage.querySelector('[data-scroll-slower]'), bar.querySelector('[data-scroll-slower]')].filter(Boolean);
  var fasterBtns = [stage.querySelector('[data-scroll-faster]'), bar.querySelector('[data-scroll-faster]')].filter(Boolean);
  var speedBtns = [stage.querySelector('[data-scroll-speed]'), bar.querySelector('[data-scroll-speed]')].filter(Boolean);
  var statusEls = [stage.querySelector('[data-scroll-status]'), bar.querySelector('[data-scroll-status]')].filter(Boolean);
  var pctEls = [stage.querySelector('[data-scroll-pct]'), bar.querySelector('[data-scroll-pct]')].filter(Boolean);
  var rangeEls = [stage.querySelector('[data-scroll-range]'), bar.querySelector('[data-scroll-range]')].filter(Boolean);
  var modeBtns = [stage.querySelector('[data-scroll-mode-switch]'), bar.querySelector('[data-scroll-mode-switch]')].filter(Boolean);
  var closeBtns = [stage.querySelector('[data-scroll-close]'), bar.querySelector('[data-scroll-close]')].filter(Boolean);

  var SPEEDS = [16, 24, 34, 46, 60, 84, 124];
  var SPEED_LABELS = ['0.5x', '0.75x', '1.0x', '1.25x', '1.5x', '2.0x', '3.0x'];
  var DEFAULT_SPEED_IDX = 2;

  function getStorage(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function setStorage(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  function normalizeSpeedIdx(val) {
    var n = parseInt(val, 10);
    if (!isNaN(n) && n >= 0 && n < SPEEDS.length) return n;
    return DEFAULT_SPEED_IDX;
  }

  function normalizeMode(val) {
    return val === 'page' ? 'page' : 'immersive';
  }

  /* State */
  var mode = normalizeMode(getStorage('pb-scroll-mode'));
  var speedIdx = normalizeSpeedIdx(getStorage('pb-scroll-speed'));
  var isOpen = false;
  var isPlaying = false;
  var isFinished = false;
  var isYielding = false;
  var isTouching = false;
  var isSeeking = false;
  var stageBuilt = false;
  var hoveringChrome = false;

  var rafId = 0;
  var lastFrameTs = 0;
  var subpixelCarry = 0;
  var yieldTimer = null;
  var dimTimer = null;
  var toastTimer = null;
  var touchStartX = 0;
  var touchStartY = 0;
  var touchMoved = false;
  var lastTouchDragTs = 0;
  var lastRenderedPct = -1;
  var lastRenderedRange = -1;
  var scrollSyncRaf = 0;
  var stageChapters = [];
  var tocOpen = false;
  var helpOpen = false;
  var activeChapterIdx = -1;
  var wakeLockSentinel = null;
  var lastSaveTs = 0;

  /* --------------------------------------------------------------------------
     Screen Wake Lock & Reading Progress Integration
     -------------------------------------------------------------------------- */
  function requestWakeLock() {
    if (!('wakeLock' in navigator) || !navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') return;
    if (document.hidden || wakeLockSentinel) return;
    navigator.wakeLock.request('screen').then(function (sentinel) {
      if (!isOpen || !isPlaying || document.hidden) {
        sentinel.release().catch(function () {});
        return;
      }
      wakeLockSentinel = sentinel;
      sentinel.addEventListener('release', function () {
        if (wakeLockSentinel === sentinel) wakeLockSentinel = null;
      });
    }).catch(function () {});
  }

  function releaseWakeLock() {
    if (!wakeLockSentinel) return;
    var s = wakeLockSentinel;
    wakeLockSentinel = null;
    try { s.release().catch(function () {}); } catch (e) {}
  }

  function persistProgress(force) {
    if (!window.PBReadingProgress || typeof window.PBReadingProgress.save !== 'function') return;
    var now = Date.now();
    if (!force && now - lastSaveTs < 1200) return;
    lastSaveTs = now;
    var ratio = mode === 'immersive' ? getStageRatio() : getPageRatio();
    window.PBReadingProgress.save(Math.round(ratio * 100));
  }

  /* --------------------------------------------------------------------------
     Immersive Chapter Navigation & Progress Ticks
     -------------------------------------------------------------------------- */
  function setHelpOpen(open) {
    if (!helpPopover || !helpToggleBtn) return;
    var next = Boolean(open);
    if (next && tocOpen) setTocOpen(false);
    helpOpen = next;
    helpPopover.hidden = !helpOpen;
    helpToggleBtn.setAttribute('aria-expanded', String(helpOpen));
    wakeChrome();
  }

  function setTocOpen(open) {
    if (!tocPopover || !tocToggleBtn) return;
    var next = Boolean(open && stageChapters.length > 0);
    if (next && helpOpen) setHelpOpen(false);
    tocOpen = next;
    tocPopover.hidden = !tocOpen;
    tocToggleBtn.setAttribute('aria-expanded', String(tocOpen));
    wakeChrome();
  }

  function getHeadingOffsetInViewport(el) {
    return el.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop;
  }

  function updateChapterTicks() {
    if (!ticksEl || !viewport || !isOpen || mode !== 'immersive' || stage.hidden) return;
    ticksEl.innerHTML = '';
    var max = getStageMaxScroll();
    if (!stageChapters.length || max <= 0) return;
    var targets = stageChapters.filter(function (c) { return c.level === 'H2'; });
    if (!targets.length) targets = stageChapters;
    var anchor = viewport.clientHeight * 0.24;
    for (var i = 0; i < targets.length; i++) {
      var raw = (getHeadingOffsetInViewport(targets[i].el) - anchor) / max;
      var ratio = clamp(raw, 0.02, 0.98);
      var tick = document.createElement('span');
      tick.className = 'pb-scroll-tick';
      tick.style.left = (ratio * 100).toFixed(2) + '%';
      ticksEl.appendChild(tick);
    }
  }

  function updateActiveChapter() {
    if (!viewport || !stageChapters.length) {
      if (chapterEl) chapterEl.hidden = true;
      return;
    }
    var vpTop = viewport.getBoundingClientRect().top;
    var threshold = viewport.clientHeight * 0.36;
    var found = -1;
    for (var i = 0; i < stageChapters.length; i++) {
      var top = stageChapters[i].el.getBoundingClientRect().top - vpTop;
      if (top <= threshold) {
        found = i;
      } else {
        break;
      }
    }
    if (found === activeChapterIdx) return;
    activeChapterIdx = found;

    if (chapterEl) {
      if (found >= 0) {
        chapterEl.textContent = stageChapters[found].text;
        chapterEl.title = stageChapters[found].text;
        chapterEl.hidden = false;
      } else {
        chapterEl.textContent = '';
        chapterEl.hidden = true;
      }
    }
    if (tocListEl) {
      var btns = tocListEl.querySelectorAll('.pb-scroll-toc__item');
      btns.forEach(function (btn, idx) {
        btn.classList.toggle('is-active', idx === found);
      });
    }
  }

  function buildStageChapters() {
    stageChapters = [];
    activeChapterIdx = -1;
    if (!stageBody) return;
    var headings = stageBody.querySelectorAll('h2, h3');
    headings.forEach(function (el) {
      var text = String(el.textContent || '').trim();
      if (!text) return;
      stageChapters.push({ el: el, text: text, level: el.tagName });
    });

    if (tocToggleBtn) {
      tocToggleBtn.hidden = stageChapters.length === 0;
    }
    if (tocCountEl) {
      tocCountEl.textContent = stageChapters.length + ' 个小节';
    }
    if (tocListEl) {
      tocListEl.innerHTML = '';
      stageChapters.forEach(function (ch) {
        var li = document.createElement('li');
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'pb-scroll-toc__item' + (ch.level === 'H3' ? ' pb-scroll-toc__item--h3' : '');
        btn.textContent = ch.text;
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          var max = getStageMaxScroll();
          var targetTop = clamp(getHeadingOffsetInViewport(ch.el) - viewport.clientHeight * 0.24, 0, max);
          viewport.scrollTop = targetTop;
          subpixelCarry = 0;
          isFinished = false;
          setTocOpen(false);
          showToast(ch.text);
          updateProgressUI(true);
          persistProgress(true);
        });
        li.appendChild(btn);
        tocListEl.appendChild(li);
      });
    }
  }

  /* --------------------------------------------------------------------------
     Lazy Content Clone for Immersive Teleprompter Stage
     -------------------------------------------------------------------------- */
  function bindClonedInteractions(container) {
    container.querySelectorAll('.pb-code-block').forEach(function (block) {
      var copyBtn = block.querySelector('.pb-code-block__copy');
      var codeEl = block.querySelector('code');
      if (!copyBtn || !codeEl) return;
      copyBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var text = codeEl.innerText || codeEl.textContent || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            copyBtn.textContent = '已复制';
            setTimeout(function () { copyBtn.textContent = '复制'; }, 1600);
          }).catch(function () {});
        }
      });
    });

    container.addEventListener('click', function (e) {
      var img = e.target.closest('img');
      if (!img) return;
      e.stopPropagation();
      var modal = document.getElementById('pb-lightbox');
      var modalImg = document.getElementById('pb-lightbox-img');
      if (!modal || !modalImg) return;
      if (isPlaying) pausePlayback(true);
      modalImg.src = img.currentSrc || img.src;
      modalImg.alt = img.alt || '';
      modal.hidden = false;
      modal.classList.add('is-open');
    });
  }

  function ensureStageBuilt() {
    if (stageBuilt || !stageBody) return;
    stageBody.innerHTML = '';
    for (var i = 0; i < bodyEl.children.length; i++) {
      var clone = bodyEl.children[i].cloneNode(true);
      if (clone.nodeType === 1) {
        if (clone.hasAttribute('id')) clone.removeAttribute('id');
        clone.classList.remove('pb-tts-active');
        clone.querySelectorAll('[id]').forEach(function (el) {
          el.removeAttribute('id');
        });
        clone.querySelectorAll('.pb-tts-active').forEach(function (el) {
          el.classList.remove('pb-tts-active');
        });
      }
      stageBody.appendChild(clone);
    }
    bindClonedInteractions(stageBody);
    buildStageChapters();
    stageBuilt = true;
  }

  /* --------------------------------------------------------------------------
     Scroll Geometry & Reading Position Sync
     -------------------------------------------------------------------------- */
  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function getTopOffset() {
    var header = document.querySelector('.pb-header');
    var tuner = document.querySelector('.pb-tuner');
    var h = header ? header.offsetHeight : 64;
    var t = tuner ? tuner.offsetHeight + 10 : 0;
    return h + t + 16;
  }

  function getPageBounds() {
    var maxDocScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    var startAnchor = sheetEl || bodyEl;
    var pageStart = Math.max(0, startAnchor.getBoundingClientRect().top + window.scrollY - getTopOffset());
    var bodyBottom = bodyEl.getBoundingClientRect().bottom + window.scrollY;
    var rawEnd = bodyBottom - window.innerHeight * 0.52;
    var pageEnd = Math.min(maxDocScroll, rawEnd);
    if (pageEnd < pageStart + 1) {
      pageEnd = Math.max(pageStart + 1, maxDocScroll);
    }
    return { start: pageStart, end: pageEnd, maxDoc: maxDocScroll };
  }

  function getPageRatio() {
    var b = getPageBounds();
    var span = Math.max(1, b.end - b.start);
    return clamp((window.scrollY - b.start) / span, 0, 1);
  }

  function getStageMaxScroll() {
    if (!viewport) return 0;
    return Math.max(0, viewport.scrollHeight - viewport.clientHeight);
  }

  function getStageRatio() {
    var max = getStageMaxScroll();
    if (max <= 0) return 0;
    return clamp(viewport.scrollTop / max, 0, 1);
  }

  function instantWindowScrollTo(y) {
    var wasAuto = root.classList.contains('is-auto-scrolling');
    root.classList.add('is-auto-scrolling');
    window.scrollTo(0, Math.max(0, y));
    if (!wasAuto && !(isOpen && mode === 'page' && isPlaying)) {
      root.classList.remove('is-auto-scrolling');
    }
  }

  function scrollPageToRatio(ratio) {
    var b = getPageBounds();
    var r = clamp(ratio, 0, 1);
    var target = b.start + r * Math.max(0, b.end - b.start);
    instantWindowScrollTo(Math.min(b.maxDoc, target));
  }

  function scrollStageToRatio(ratio) {
    if (!viewport) return;
    var max = getStageMaxScroll();
    viewport.scrollTop = clamp(ratio, 0, 1) * max;
  }

  /* --------------------------------------------------------------------------
     UI Synchronization, Toast & Chrome Auto-Dim
     -------------------------------------------------------------------------- */
  function showToast(msg) {
    if (!toastEl || !isOpen) return;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastEl.textContent = msg;
    toastEl.hidden = false;
    toastEl.classList.remove('is-visible');
    void toastEl.offsetWidth;
    toastEl.classList.add('is-visible');
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-visible');
      toastTimer = setTimeout(function () {
        if (!toastEl.classList.contains('is-visible')) {
          toastEl.hidden = true;
        }
      }, 220);
    }, 950);
  }

  function clearDimTimer() {
    if (dimTimer) {
      clearTimeout(dimTimer);
      dimTimer = null;
    }
  }

  function wakeChrome() {
    clearDimTimer();
    stage.classList.remove('is-chrome-dim');
    if (isOpen && mode === 'immersive' && isPlaying && !isYielding && !isFinished && !hoveringChrome && !tocOpen && !helpOpen) {
      dimTimer = setTimeout(function () {
        if (isOpen && mode === 'immersive' && isPlaying && !isYielding && !isFinished && !hoveringChrome && !tocOpen && !helpOpen) {
          stage.classList.add('is-chrome-dim');
        }
      }, 3000);
    }
  }

  function getStatusText() {
    if (isFinished) return '已读完';
    if (isYielding || isTouching) return '手动微调中…';
    if (!isPlaying) return '已暂停';
    var isDesktop = window.innerWidth > 720;
    if (mode === 'immersive') {
      return isDesktop ? 'Space 暂停 · ←/→ 调速 · ? 快捷键' : '滚动中 · 轻点正文暂停';
    }
    return isDesktop ? '自动滚动中 · ←/→ 调速 · Space 暂停' : '自动滚动中';
  }

  function updateProgressUI(force) {
    var ratio = mode === 'immersive' ? getStageRatio() : getPageRatio();
    var pct = Math.round(ratio * 100);
    var rangeVal = Math.round(ratio * 1000);

    if (force || pct !== lastRenderedPct) {
      lastRenderedPct = pct;
      var pctText = pct + '%';
      pctEls.forEach(function (el) { el.textContent = pctText; });
    }
    if ((force || rangeVal !== lastRenderedRange) && !isSeeking) {
      lastRenderedRange = rangeVal;
      var rangeStr = String(rangeVal);
      rangeEls.forEach(function (el) { el.value = rangeStr; });
    }
    if (mode === 'immersive' && !stage.hidden) {
      updateActiveChapter();
    }
  }

  function syncUI(forceProgress) {
    var immersiveActive = isOpen && mode === 'immersive';
    var pageBarActive = isOpen && mode === 'page';

    stage.hidden = !immersiveActive;
    bar.hidden = !pageBarActive;

    stage.classList.toggle('is-playing', immersiveActive && isPlaying);
    bar.classList.toggle('is-playing', pageBarActive && isPlaying);

    root.classList.toggle('is-scroll-stage-open', immersiveActive);
    document.body.classList.toggle('is-scroll-stage-open', immersiveActive);
    document.body.classList.toggle('has-scroll-bar', pageBarActive);

    if (pageBarActive && isPlaying) {
      root.classList.add('is-auto-scrolling');
    } else if (!isPlaying || !pageBarActive) {
      root.classList.remove('is-auto-scrolling');
    }

    toggleBtn.classList.toggle('is-active', isOpen);
    toggleBtn.classList.toggle('is-playing', isOpen && isPlaying);
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
    toggleBtn.setAttribute('aria-controls', mode === 'page' ? 'pb-scroll-bar' : 'pb-scroll-stage');

    if (btnLabel) {
      if (!isOpen) btnLabel.textContent = '滚动';
      else if (isPlaying) btnLabel.textContent = '暂停';
      else btnLabel.textContent = '继续';
    }

    var playLabel = isFinished ? '从头开始滚动' : (isPlaying ? '暂停滚动' : '继续滚动');
    playBtns.forEach(function (btn) {
      btn.setAttribute('aria-label', playLabel);
      btn.setAttribute('title', playLabel + ' (Space)');
    });

    var speedLabel = SPEED_LABELS[speedIdx];
    speedBtns.forEach(function (btn) { btn.textContent = speedLabel; });
    slowerBtns.forEach(function (btn) { btn.disabled = speedIdx <= 0; });
    fasterBtns.forEach(function (btn) { btn.disabled = speedIdx >= SPEEDS.length - 1; });

    var statusText = getStatusText();
    statusEls.forEach(function (el) { el.textContent = statusText; });

    updateProgressUI(Boolean(forceProgress));
    wakeChrome();
  }

  /* --------------------------------------------------------------------------
     Sub-Pixel rAF Scrolling Loop
     -------------------------------------------------------------------------- */
  function stopRaf() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastFrameTs = 0;
    subpixelCarry = 0;
  }

  function clearYield() {
    if (yieldTimer) {
      clearTimeout(yieldTimer);
      yieldTimer = null;
    }
    isYielding = false;
  }

  function isAtEnd() {
    if (mode === 'immersive') {
      var max = getStageMaxScroll();
      return max <= 0 || viewport.scrollTop >= max - 2;
    }
    var b = getPageBounds();
    return window.scrollY >= b.end - 2 || window.scrollY >= b.maxDoc - 2;
  }

  function handleReachedEnd() {
    stopRaf();
    clearYield();
    releaseWakeLock();
    isPlaying = false;
    isFinished = true;
    root.classList.remove('is-auto-scrolling');
    persistProgress(true);
    showToast('已读完');
    syncUI(true);
  }

  function step(now) {
    if (!isOpen || !isPlaying) {
      rafId = 0;
      return;
    }

    if (!lastFrameTs) lastFrameTs = now;
    var dt = Math.min(Math.max((now - lastFrameTs) / 1000, 0), 0.1);
    lastFrameTs = now;

    if (!isYielding && !isTouching && !isSeeking) {
      subpixelCarry += SPEEDS[speedIdx] * dt;
      if (subpixelCarry >= 1) {
        var delta = Math.floor(subpixelCarry);
        subpixelCarry -= delta;

        if (mode === 'immersive') {
          var max = getStageMaxScroll();
          var nextStageTop = Math.min(max, viewport.scrollTop + delta);
          viewport.scrollTop = nextStageTop;
          if (nextStageTop >= max - 2) {
            updateProgressUI(true);
            handleReachedEnd();
            return;
          }
        } else {
          root.classList.add('is-auto-scrolling');
          var b = getPageBounds();
          var targetLimit = Math.min(b.end, b.maxDoc);
          var nextY = Math.min(targetLimit, window.scrollY + delta);
          window.scrollTo(0, nextY);
          if (window.scrollY >= targetLimit - 2 || nextY >= targetLimit - 2) {
            updateProgressUI(true);
            handleReachedEnd();
            return;
          }
        }
        updateProgressUI(false);
        persistProgress(false);
      }
    }

    rafId = requestAnimationFrame(step);
  }

  function startPlayback(fromToast) {
    if (!isOpen) return;
    if (isFinished) {
      if (mode === 'immersive') viewport.scrollTop = 0;
      else scrollPageToRatio(0);
      isFinished = false;
    }
    isPlaying = true;
    clearYield();
    subpixelCarry = 0;
    lastFrameTs = 0;
    if (mode === 'page') {
      root.classList.add('is-auto-scrolling');
    }
    if (!rafId) {
      rafId = requestAnimationFrame(step);
    }
    requestWakeLock();
    if (fromToast) showToast('继续滚动');
    syncUI(true);
  }

  function pausePlayback(silent) {
    stopRaf();
    clearYield();
    releaseWakeLock();
    isPlaying = false;
    root.classList.remove('is-auto-scrolling');
    persistProgress(true);
    if (!silent) showToast('已暂停');
    syncUI(true);
  }

  function togglePlayback(withToast) {
    if (!isOpen) return;
    if (isPlaying) pausePlayback(!withToast);
    else startPlayback(withToast);
  }

  /* --------------------------------------------------------------------------
     Open / Close / Mode Switch
     -------------------------------------------------------------------------- */
  function openReader(targetMode) {
    if (targetMode) mode = normalizeMode(targetMode);
    isOpen = true;
    isFinished = false;
    clearYield();

    if (mode === 'immersive') {
      ensureStageBuilt();
      var startRatio = window.scrollY < 120 ? 0 : getPageRatio();
      syncUI(true);
      requestAnimationFrame(function () {
        updateChapterTicks();
        scrollStageToRatio(startRatio);
        if (isAtEnd() && getStageMaxScroll() > 0) {
          viewport.scrollTop = 0;
        }
        if (viewport) viewport.focus({ preventScroll: true });
        startPlayback(false);
      });
    } else {
      syncUI(true);
      if (isAtEnd()) {
        scrollPageToRatio(0);
      }
      startPlayback(false);
    }
  }

  function closeReader() {
    if (!isOpen) return;
    var wasImmersive = mode === 'immersive';
    var savedRatio = wasImmersive ? getStageRatio() : 0;

    stopRaf();
    clearYield();
    clearDimTimer();
    releaseWakeLock();
    setTocOpen(false);
    setHelpOpen(false);
    persistProgress(true);
    isPlaying = false;
    isFinished = false;
    isOpen = false;
    isTouching = false;
    isSeeking = false;
    root.classList.remove('is-auto-scrolling');
    syncUI(false);

    if (wasImmersive && savedRatio > 0.02) {
      scrollPageToRatio(savedRatio);
    }
    toggleBtn.focus({ preventScroll: true });
  }

  function switchMode() {
    if (!isOpen) return;
    var wasPlaying = isPlaying;
    var prevMode = mode;
    var ratio = prevMode === 'immersive' ? getStageRatio() : (window.scrollY < 120 ? 0 : getPageRatio());

    stopRaf();
    clearYield();
    setTocOpen(false);
    setHelpOpen(false);
    isFinished = false;
    mode = prevMode === 'immersive' ? 'page' : 'immersive';
    setStorage('pb-scroll-mode', mode);

    if (mode === 'immersive') {
      ensureStageBuilt();
      syncUI(true);
      requestAnimationFrame(function () {
        updateChapterTicks();
        scrollStageToRatio(ratio);
        if (viewport) viewport.focus({ preventScroll: true });
        if (wasPlaying) startPlayback(false);
        else syncUI(true);
      });
    } else {
      syncUI(true);
      if (ratio > 0.02) {
        scrollPageToRatio(ratio);
      }
      if (wasPlaying) startPlayback(false);
      else syncUI(true);
    }
  }

  function setSpeedIndex(idx) {
    var nextIdx = clamp(idx, 0, SPEEDS.length - 1);
    if (nextIdx === speedIdx) {
      showToast('速度 ' + SPEED_LABELS[speedIdx]);
      return;
    }
    speedIdx = nextIdx;
    subpixelCarry = 0;
    setStorage('pb-scroll-speed', String(speedIdx));
    showToast('速度 ' + SPEED_LABELS[speedIdx]);
    syncUI(false);
  }

  function adjustSpeed(delta) {
    setSpeedIndex(speedIdx + delta);
  }

  function resetSpeed() {
    setSpeedIndex(DEFAULT_SPEED_IDX);
  }

  /* --------------------------------------------------------------------------
     Manual Override / Yield Handlers
     -------------------------------------------------------------------------- */
  function triggerYield(delayMs) {
    if (!isOpen || !isPlaying) return;
    isYielding = true;
    isFinished = false;
    subpixelCarry = 0;
    if (yieldTimer) clearTimeout(yieldTimer);
    syncUI(false);
    yieldTimer = setTimeout(function () {
      yieldTimer = null;
      isYielding = false;
      lastFrameTs = 0;
      subpixelCarry = 0;
      if (isOpen && isPlaying && isAtEnd()) {
        handleReachedEnd();
        return;
      }
      syncUI(true);
    }, delayMs);
  }

  function handleWheel(inStage) {
    if (!isOpen || !isPlaying) return;
    if (inStage && mode !== 'immersive') return;
    if (!inStage && mode !== 'page') return;
    triggerYield(1200);
  }

  function handleTouchStart(ev, inStage) {
    if (!isOpen) return;
    if (inStage && mode !== 'immersive') return;
    if (!inStage && mode !== 'page') return;
    var t = ev.touches && ev.touches[0];
    if (t) {
      touchStartX = t.clientX;
      touchStartY = t.clientY;
    }
    touchMoved = false;
    if (isPlaying) {
      isTouching = true;
      subpixelCarry = 0;
      syncUI(false);
    }
  }

  function handleTouchMove(ev) {
    if (!isOpen) return;
    var t = ev.touches && ev.touches[0];
    if (t) {
      var dx = Math.abs(t.clientX - touchStartX);
      var dy = Math.abs(t.clientY - touchStartY);
      if (dx > 8 || dy > 8) {
        touchMoved = true;
      }
    }
  }

  function handleTouchEnd() {
    if (!isOpen) return;
    if (touchMoved) {
      lastTouchDragTs = Date.now();
    }
    if (isTouching) {
      isTouching = false;
      if (touchMoved) {
        triggerYield(900);
      } else {
        lastFrameTs = 0;
        syncUI(false);
      }
    }
    touchMoved = false;
  }

  function scheduleScrollProgressSync() {
    if (!isOpen || scrollSyncRaf) return;
    scrollSyncRaf = requestAnimationFrame(function () {
      scrollSyncRaf = 0;
      if (isFinished && !isAtEnd()) {
        isFinished = false;
        syncUI(true);
        return;
      }
      updateProgressUI(false);
    });
  }

  /* --------------------------------------------------------------------------
     Event Bindings
     -------------------------------------------------------------------------- */
  toggleBtn.addEventListener('click', function () {
    if (!isOpen) openReader(mode);
    else togglePlayback(false);
  });

  playBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { togglePlayback(true); });
  });

  slowerBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { adjustSpeed(-1); });
  });

  fasterBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { adjustSpeed(1); });
  });

  speedBtns.forEach(function (btn) {
    btn.addEventListener('click', resetSpeed);
  });

  modeBtns.forEach(function (btn) {
    btn.addEventListener('click', switchMode);
  });

  closeBtns.forEach(function (btn) {
    btn.addEventListener('click', closeReader);
  });

  if (restartBtn) {
    restartBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      isFinished = false;
      if (mode === 'immersive') viewport.scrollTop = 0;
      else scrollPageToRatio(0);
      startPlayback(false);
    });
  }

  rangeEls.forEach(function (range) {
    range.addEventListener('input', function () {
      isSeeking = true;
      var ratio = clamp((parseInt(range.value, 10) || 0) / 1000, 0, 1);
      var pct = Math.round(ratio * 100);
      lastRenderedPct = pct;
      pctEls.forEach(function (el) { el.textContent = pct + '%'; });
      rangeEls.forEach(function (other) {
        if (other !== range) other.value = range.value;
      });
      if (mode === 'immersive') scrollStageToRatio(ratio);
      else scrollPageToRatio(ratio);
      wakeChrome();
    });

    range.addEventListener('change', function () {
      isSeeking = false;
      lastFrameTs = 0;
      subpixelCarry = 0;
      if (isFinished && !isAtEnd()) {
        isFinished = false;
      }
      syncUI(true);
    });
  });

  if (viewport) {
    viewport.addEventListener('wheel', function () { handleWheel(true); }, { passive: true });
    viewport.addEventListener('scroll', scheduleScrollProgressSync, { passive: true });
    viewport.addEventListener('touchstart', function (e) { handleTouchStart(e, true); }, { passive: true });
    viewport.addEventListener('touchmove', handleTouchMove, { passive: true });
    viewport.addEventListener('touchend', handleTouchEnd, { passive: true });
    viewport.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    viewport.addEventListener('click', function (e) {
      if (!isOpen || mode !== 'immersive') return;
      if (Date.now() - lastTouchDragTs < 300) return;
      if (e.target.closest('a, button, input, select, textarea, summary, img, .pb-code-block__copy')) return;
      var sel = window.getSelection ? window.getSelection() : null;
      if (sel && String(sel.toString() || '').trim()) return;
      togglePlayback(true);
    });
  }

  window.addEventListener('wheel', function () { handleWheel(false); }, { passive: true });
  window.addEventListener('scroll', scheduleScrollProgressSync, { passive: true });
  window.addEventListener('touchstart', function (e) { handleTouchStart(e, false); }, { passive: true });
  window.addEventListener('touchmove', handleTouchMove, { passive: true });
  window.addEventListener('touchend', handleTouchEnd, { passive: true });
  window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
  window.addEventListener('resize', function () {
    if (isOpen) {
      updateChapterTicks();
      updateProgressUI(true);
    }
  }, { passive: true });

  if (helpToggleBtn && helpPopover) {
    helpToggleBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setHelpOpen(helpPopover.hidden);
    });
  }

  if (tocToggleBtn && tocPopover) {
    tocToggleBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setTocOpen(tocPopover.hidden);
    });
  }

  document.addEventListener('click', function (e) {
    if (helpOpen && helpPopover && !helpPopover.contains(e.target) && !e.target.closest('[data-scroll-help-toggle]')) {
      setHelpOpen(false);
    }
    if (tocOpen && tocPopover && !tocPopover.contains(e.target) && !e.target.closest('[data-scroll-toc-toggle]')) {
      setTocOpen(false);
    }
    if (isOpen && mode === 'immersive' && e.target.closest('[data-size-btn], [data-font-btn]')) {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          updateChapterTicks();
          updateProgressUI(true);
        });
      });
    }
  });

  /* Chrome Wake / Auto-Dim */
  stage.addEventListener('mousemove', wakeChrome, { passive: true });
  stage.addEventListener('touchstart', wakeChrome, { passive: true });
  chromeEls.forEach(function (el) {
    el.addEventListener('mouseenter', function () {
      hoveringChrome = true;
      wakeChrome();
    });
    el.addEventListener('mouseleave', function () {
      hoveringChrome = false;
      wakeChrome();
    });
  });

  /* Coordinate with Modals (Search, Share, Lightbox) */
  document.addEventListener('click', function (e) {
    if (!isOpen || !isPlaying) return;
    if (e.target.closest('[data-search-trigger], [data-share-open], [data-quote-share]')) {
      pausePlayback(true);
    }
  });

  function hasOpenModal() {
    return Boolean(document.querySelector('.pb-modal.is-open'));
  }

  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      if (isOpen && isPlaying) pausePlayback(true);
      return;
    }

    if (e.metaKey || e.ctrlKey || e.altKey || hasOpenModal()) return;

    var active = document.activeElement;
    var tag = active && active.tagName ? active.tagName : '';
    var isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (active && active.isContentEditable);

    if (!isOpen) {
      if (!isTyping && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        openReader(mode);
      }
      return;
    }

    wakeChrome();

    if (e.key === 'Escape') {
      e.preventDefault();
      if (helpOpen) {
        setHelpOpen(false);
      } else if (tocOpen) {
        setTocOpen(false);
      } else {
        closeReader();
      }
      return;
    }

    if (isTyping) return;

    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      togglePlayback(true);
    } else if (e.key === 'ArrowLeft' || e.key === '-' || e.key === '[') {
      e.preventDefault();
      adjustSpeed(-1);
    } else if (e.key === 'ArrowRight' || e.key === '+' || e.key === '=' || e.key === ']') {
      e.preventDefault();
      adjustSpeed(1);
    } else if (e.key === '0') {
      e.preventDefault();
      resetSpeed();
    } else if (/^[1-7]$/.test(e.key)) {
      e.preventDefault();
      setSpeedIndex(parseInt(e.key, 10) - 1);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (isPlaying) triggerYield(1000);
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      switchMode();
    } else if (e.key === '?' && mode === 'immersive') {
      e.preventDefault();
      setHelpOpen(!helpOpen);
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      releaseWakeLock();
      if (isOpen && isPlaying) {
        pausePlayback(true);
      }
    }
  });

  function openAtRatio(ratio) {
    mode = 'immersive';
    isOpen = true;
    isFinished = false;
    clearYield();
    ensureStageBuilt();
    syncUI(true);
    requestAnimationFrame(function () {
      updateChapterTicks();
      scrollStageToRatio(clamp(Number(ratio) || 0, 0, 1));
      if (isAtEnd() && getStageMaxScroll() > 0) {
        viewport.scrollTop = 0;
      }
      if (viewport) viewport.focus({ preventScroll: true });
      startPlayback(false);
    });
  }

  window.PBScrollReader = {
    openAtRatio: openAtRatio
  };

  function cleanup() {
    stopRaf();
    clearYield();
    clearDimTimer();
    releaseWakeLock();
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    if (scrollSyncRaf) {
      cancelAnimationFrame(scrollSyncRaf);
      scrollSyncRaf = 0;
    }
    root.classList.remove('is-auto-scrolling', 'is-scroll-stage-open');
    document.body.classList.remove('is-scroll-stage-open', 'has-scroll-bar');
  }

  window.addEventListener('beforeunload', cleanup);
  window.addEventListener('pagehide', cleanup);

  function checkAutoOpenFromUrl() {
    var params = new URLSearchParams(window.location.search || '');
    if (params.get('autoscroll') !== '1') return;
    var wantsResume = params.get('resume') === '1';
    var startRatio = 0;
    if (wantsResume && window.PBReadingProgress && typeof window.PBReadingProgress.getSaved === 'function') {
      var saved = window.PBReadingProgress.getSaved();
      if (saved && !saved.finished && saved.pct >= 8) {
        startRatio = saved.pct / 100;
      }
    }
    params.delete('autoscroll');
    params.delete('resume');
    if (history && history.replaceState) {
      var nextQs = params.toString();
      try {
        history.replaceState(null, '', window.location.pathname + (nextQs ? '?' + nextQs : '') + window.location.hash);
      } catch (e) {}
    }
    requestAnimationFrame(function () {
      openAtRatio(startRatio);
    });
  }

  syncUI(true);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkAutoOpenFromUrl);
  } else {
    checkAutoOpenFromUrl();
  }
})();
