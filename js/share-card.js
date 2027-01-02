(function () {
  var dataEl = document.getElementById('pb-article-data');
  var modal = document.getElementById('pb-share-modal');
  var canvas = document.getElementById('pb-share-canvas');
  var statusEl = document.getElementById('pb-share-status');
  if (!dataEl || !modal || !canvas) return;

  var article = {};
  try {
    article = JSON.parse(dataEl.textContent || '{}');
    if (typeof article === 'string') article = JSON.parse(article);
  } catch (e) { return; }

  var cardTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  var cardMode = 'article';
  var activeQuote = '';
  var shareTitleEl = document.getElementById('pb-share-title');
  var modeWrapEl = modal.querySelector('[data-share-mode-wrap]');
  var popover = document.getElementById('pb-quote-popover');
  var copyQuoteLabel = popover ? popover.querySelector('[data-quote-copy-label]') : null;
  var pendingQuoteText = '';
  var selTimer = null;
  var copyFlashTimer = null;

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapCJKText(ctx, text, maxWidth, maxLines) {
    var chars = Array.from(String(text || '').trim());
    var lines = [];
    var current = '';

    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      var test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = ch;
        if (lines.length === maxLines) {
          var last = lines[maxLines - 1];
          while (last.length > 1 && ctx.measureText(last + '…').width > maxWidth) {
            last = last.slice(0, -1);
          }
          lines[maxLines - 1] = last + '…';
          return lines;
        }
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  function drawCover(ctx, cx, cy, w, h, isDark) {
    var bg = isDark ? (article.coverDark || '#2c2923') : (article.coverLight || '#ebe4d3');
    var accent = article.accent || '#b38230';
    var ink = isDark ? '#efe9dc' : '#242019';
    var muted = isDark ? 'rgba(239,233,220,0.62)' : 'rgba(36,32,25,0.58)';
    var patInk = isDark ? 'rgba(239,233,220,0.08)' : 'rgba(36,32,25,0.075)';

    ctx.save();
    ctx.shadowColor = isDark ? 'rgba(0,0,0,0.5)' : 'rgba(36,28,16,0.18)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;

    roundRect(ctx, cx, cy, w, h, 14);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRect(ctx, cx, cy, w, h, 14);
    ctx.clip();

    // Subtle graph pattern on book cover
    ctx.strokeStyle = patInk;
    ctx.lineWidth = 1;
    for (var gx = cx + 18; gx < cx + w; gx += 20) {
      ctx.beginPath(); ctx.moveTo(gx, cy); ctx.lineTo(gx, cy + h); ctx.stroke();
    }
    for (var gy = cy + 18; gy < cy + h; gy += 20) {
      ctx.beginPath(); ctx.moveTo(cx, gy); ctx.lineTo(cx + w, gy); ctx.stroke();
    }

    // Left spine crease
    var grad = ctx.createLinearGradient(cx, 0, cx + 22, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0.18)');
    grad.addColorStop(0.4, isDark ? 'rgba(255,245,220,0.08)' : 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.75, 'rgba(0,0,0,0.12)');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(cx, cy, 22, h);

    // Right page-edge stack
    ctx.fillStyle = isDark ? '#3a352e' : '#f7f2e5';
    ctx.fillRect(cx + w - 7, cy + 6, 7, h - 12);

    // Top metadata inside cover
    ctx.fillStyle = muted;
    ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(article.vol || 'BOOK', cx + 32, cy + 40);

    // Category label inside cover center
    ctx.textAlign = 'center';
    ctx.font = '500 18px "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.fillText(article.category || '博客文章', cx + w / 2 + 4, cy + 126);

    // Bracket title inside cover
    ctx.font = '700 28px "Noto Serif SC", "Songti SC", Georgia, serif';
    var cLines = wrapCJKText(ctx, article.title || '', w - 84, 3);
    var lineH = 38;
    var boxH = cLines.length * lineH + 26;
    var boxY = cy + h / 2 - boxH / 2 + 12;
    var boxW = w - 62;
    var boxX = cx + 35;

    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(boxX + 12, boxY);
    ctx.lineTo(boxX, boxY);
    ctx.lineTo(boxX, boxY + boxH);
    ctx.lineTo(boxX + 12, boxY + boxH);
    ctx.moveTo(boxX + boxW - 12, boxY);
    ctx.lineTo(boxX + boxW, boxY);
    ctx.lineTo(boxX + boxW, boxY + boxH);
    ctx.lineTo(boxX + boxW - 12, boxY + boxH);
    ctx.stroke();

    ctx.fillStyle = ink;
    for (var i = 0; i < cLines.length; i++) {
      ctx.fillText(cLines[i], cx + w / 2 + 4, boxY + 40 + i * lineH);
    }

    // Bottom cover footer
    ctx.strokeStyle = isDark ? 'rgba(239,233,220,0.18)' : 'rgba(36,32,25,0.16)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx + 32, cy + h - 48);
    ctx.lineTo(cx + w - 24, cy + h - 48);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = muted;
    ctx.font = '500 16px "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(article.author || 'Chen Guixian', cx + 32, cy + h - 22);
    ctx.textAlign = 'right';
    ctx.fillText(article.readingTime || '', cx + w - 22, cy + h - 22);
    ctx.restore();

    // Outer cover hairline
    roundRect(ctx, cx, cy, w, h, 14);
    ctx.strokeStyle = isDark ? 'rgba(255,248,232,0.14)' : 'rgba(36,32,25,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function getPalette(isDark) {
    return {
      isDark: isDark,
      bgOuter: isDark ? '#171614' : '#f6f2e8',
      bgCard: isDark ? '#201e1b' : '#fdfbf5',
      gridInk: isDark ? 'rgba(236,224,198,0.05)' : 'rgba(132,118,92,0.10)',
      ink: isDark ? '#ece7dc' : '#221f1a',
      secondary: isDark ? '#bbb2a2' : '#585146',
      muted: isDark ? '#8d8475' : '#847b6c',
      border: isDark ? 'rgba(236,224,198,0.16)' : 'rgba(98,86,65,0.18)',
      accent: isDark ? '#d8ac5c' : '#b38230',
      accentSoft: isDark ? 'rgba(216,172,92,0.22)' : 'rgba(179,130,48,0.18)',
      pillBg: isDark ? '#2b2722' : '#efe7d6'
    };
  }

  function wrapQuoteParagraphs(ctx, text, maxWidth, maxLines) {
    var paras = String(text || '').replace(/\r\n/g, '\n').split(/\n+/).map(function (p) {
      return p.trim();
    }).filter(Boolean);
    var lines = [];
    for (var p = 0; p < paras.length; p++) {
      var remaining = maxLines - lines.length;
      if (remaining <= 0) break;
      var wrapped = wrapCJKText(ctx, paras[p], maxWidth, remaining);
      for (var i = 0; i < wrapped.length; i++) {
        lines.push(wrapped[i]);
      }
      if (p < paras.length - 1 && lines.length < maxLines) {
        lines.push('');
      }
    }
    return lines;
  }

  function drawCardChrome(ctx, p, W, H, badgeText) {
    // Outer backdrop
    ctx.fillStyle = p.bgOuter;
    ctx.fillRect(0, 0, W, H);

    // Main paper sheet
    roundRect(ctx, 28, 28, W - 56, H - 56, 28);
    ctx.fillStyle = p.bgCard;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner subtle frame
    ctx.save();
    roundRect(ctx, 44, 44, W - 88, H - 88, 20);
    ctx.clip();
    ctx.strokeStyle = p.gridInk;
    ctx.lineWidth = 1;
    for (var gx = 44; gx < W - 44; gx += 32) {
      ctx.beginPath(); ctx.moveTo(gx, 44); ctx.lineTo(gx, H - 44); ctx.stroke();
    }
    for (var gy = 44; gy < H - 44; gy += 32) {
      ctx.beginPath(); ctx.moveTo(44, gy); ctx.lineTo(W - 44, gy); ctx.stroke();
    }
    ctx.restore();

    roundRect(ctx, 44, 44, W - 88, H - 88, 20);
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Top Header Bar
    ctx.fillStyle = p.ink;
    ctx.font = '700 24px "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('✦  ' + (article.siteTitle || 'Guixian 的日常记录'), 84, 108);

    // Top-right pill badge
    ctx.font = '600 20px "PingFang SC", "Noto Sans SC", sans-serif';
    var bw = ctx.measureText(badgeText).width + 36;
    roundRect(ctx, W - 84 - bw, 76, bw, 44, 22);
    ctx.fillStyle = p.pillBg;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = p.accent;
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, W - 84 - bw / 2, 105);

    // Divider with star
    var dy = 1020;
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(84, dy);
    ctx.lineTo(W / 2 - 28, dy);
    ctx.moveTo(W / 2 + 28, dy);
    ctx.lineTo(W - 84, dy);
    ctx.stroke();
    ctx.fillStyle = p.accent;
    ctx.textAlign = 'center';
    ctx.font = '600 22px sans-serif';
    ctx.fillText('✦', W / 2, dy + 7);

    // Bottom Brand + URL Pill + QR Code
    ctx.textAlign = 'left';
    ctx.fillStyle = p.ink;
    ctx.font = '700 26px "Noto Serif SC", Georgia, serif';
    ctx.fillText(article.siteTitle || 'Guixian 的日常记录', 84, 1086);

    ctx.fillStyle = p.muted;
    ctx.font = '400 20px "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.fillText(article.siteTagline || 'blog ✦ chenguixian ✦ com', 84, 1122);

    // URL pill
    var urlText = article.displayUrl || article.url || '';
    ctx.font = '500 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    var maxUrlW = W - 84 - 220 - 40;
    var urlLines = wrapCJKText(ctx, urlText, maxUrlW - 32, 1);
    var urlShown = urlLines[0] || '';
    var uw = Math.min(maxUrlW, ctx.measureText(urlShown).width + 32);
    roundRect(ctx, 84, 1148, uw, 40, 20);
    ctx.fillStyle = p.pillBg;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = p.secondary;
    ctx.fillText(urlShown, 100, 1174);

    // QR Code box
    if (window.PBQRCode) {
      var qr = window.PBQRCode.generate(article.url || window.location.href);
      var qrSize = 136;
      var qx = W - 84 - qrSize;
      var qy = 1054;
      roundRect(ctx, qx - 10, qy - 10, qrSize + 20, qrSize + 20, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      var cell = qrSize / qr.size;
      ctx.fillStyle = '#1b1915';
      for (var r = 0; r < qr.size; r++) {
        for (var c = 0; c < qr.size; c++) {
          if (qr.modules[r][c]) {
            ctx.fillRect(
              qx + Math.floor(c * cell),
              qy + Math.floor(r * cell),
              Math.ceil(cell),
              Math.ceil(cell)
            );
          }
        }
      }

      ctx.fillStyle = p.muted;
      ctx.font = '500 16px "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('扫码阅读全文', qx + qrSize / 2, qy + qrSize + 30);
    }
  }

  function drawArticleBody(ctx, p, W) {
    // Central 3D Book Cover
    drawCover(ctx, (W - 310) / 2, 158, 310, 412, p.isDark);

    // Article Title
    ctx.fillStyle = p.ink;
    ctx.textAlign = 'left';
    ctx.font = '700 40px "Noto Serif SC", "Songti SC", Georgia, serif';
    var titleLines = wrapCJKText(ctx, article.title || '', W - 168, 2);
    var ty = 642;
    for (var ti = 0; ti < titleLines.length; ti++) {
      ctx.fillText(titleLines[ti], 84, ty + ti * 54);
    }

    // Excerpt
    var ey = ty + titleLines.length * 54 + 18;
    ctx.fillStyle = p.secondary;
    ctx.font = '400 26px "PingFang SC", "Noto Sans SC", sans-serif';
    var exLines = wrapCJKText(ctx, article.excerpt || '', W - 168, 3);
    for (var ei = 0; ei < exLines.length; ei++) {
      ctx.fillText(exLines[ei], 84, ey + ei * 40);
    }

    // Meta row
    var my = ey + Math.max(exLines.length, 1) * 40 + 26;
    ctx.fillStyle = p.muted;
    ctx.font = '500 22px "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.fillText(
      (article.author || 'Chen Guixian') + '  ·  ' + (article.date || '') + '  ·  ' + (article.readingTime || ''),
      84,
      my
    );
  }

  function drawQuoteBody(ctx, p, W) {
    var quoteText = String(activeQuote || '').trim();
    var qLen = Array.from(quoteText).length;
    var fontSize = qLen <= 70 ? 36 : (qLen <= 150 ? 31 : 27);
    var lineH = Math.round(fontSize * 1.62);
    var maxWidth = W - 216;

    // Decorative opening quote mark
    ctx.fillStyle = p.accentSoft;
    ctx.textAlign = 'left';
    ctx.font = '700 170px Georgia, "Noto Serif SC", serif';
    ctx.fillText('“', 74, 305);

    ctx.font = '600 ' + fontSize + 'px "Noto Serif SC", "Songti SC", Georgia, serif';
    var lines = wrapQuoteParagraphs(ctx, quoteText, maxWidth, 11);
    var totalH = 0;
    for (var i = 0; i < lines.length; i++) {
      totalH += lines[i] === '' ? Math.round(lineH * 0.48) : lineH;
    }

    var zoneTop = 260;
    var zoneBottom = 815;
    var startY = Math.max(zoneTop + fontSize, zoneTop + (zoneBottom - zoneTop - totalH) / 2 + fontSize * 0.85);

    // Vertical ochre accent bar
    var barTop = startY - fontSize;
    ctx.fillStyle = p.accent;
    roundRect(ctx, 88, barTop, 6, Math.max(lineH, totalH + 6), 3);
    ctx.fill();

    // Render quote text lines
    ctx.fillStyle = p.ink;
    var curY = startY;
    for (var li = 0; li < lines.length; li++) {
      if (lines[li] === '') {
        curY += Math.round(lineH * 0.48);
      } else {
        ctx.fillText(lines[li], 118, curY);
        curY += lineH;
      }
    }

    // Attribution block
    var attrY = Math.max(curY + 34, 830);
    ctx.fillStyle = p.secondary;
    ctx.font = '600 24px "PingFang SC", "Noto Sans SC", sans-serif';
    var attrLines = wrapCJKText(ctx, '—— 摘自《' + (article.title || '') + '》', W - 202, 2);
    for (var ai = 0; ai < attrLines.length; ai++) {
      ctx.fillText(attrLines[ai], 118, attrY + ai * 36);
    }

    var metaY = attrY + attrLines.length * 36 + 10;
    ctx.fillStyle = p.muted;
    ctx.font = '500 20px "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.fillText(
      (article.author || 'Chen Guixian') + (article.date ? '  ·  ' + article.date : ''),
      118,
      metaY
    );
  }

  function renderCard() {
    var ctx = canvas.getContext('2d');
    var W = 960;
    var H = 1280;
    var p = getPalette(cardTheme === 'dark');
    var badgeText = cardMode === 'quote'
      ? ('书摘 · ' + (article.category || '随笔'))
      : ((article.vol || 'NOTE') + ' · ' + (article.category || '随笔'));

    drawCardChrome(ctx, p, W, H, badgeText);
    if (cardMode === 'quote' && activeQuote) {
      drawQuoteBody(ctx, p, W);
    } else {
      drawArticleBody(ctx, p, W);
    }
  }

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function syncStyleBtns() {
    modal.querySelectorAll('[data-share-style]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-share-style') === cardTheme);
    });
    modal.querySelectorAll('[data-share-mode]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-share-mode') === cardMode);
    });
    if (modeWrapEl) {
      modeWrapEl.hidden = !activeQuote;
    }
    if (shareTitleEl) {
      shareTitleEl.textContent = cardMode === 'quote' ? '金句书摘卡' : '分享卡片';
    }
  }

  function openModal(initialMode, quoteText) {
    if (initialMode === 'quote' && quoteText) {
      activeQuote = quoteText;
      cardMode = 'quote';
    } else {
      activeQuote = '';
      cardMode = 'article';
    }
    cardTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
    syncStyleBtns();
    renderCard();
    setStatus('');
    modal.hidden = false;
    modal.classList.add('is-open');
  }

  function closeModal() {
    modal.classList.remove('is-open');
    modal.hidden = true;
  }

  /* --------------------------------------------------------------------------
     Floating Text-Selection Quote Popover
     -------------------------------------------------------------------------- */
  function hidePopover() {
    if (!popover) return;
    popover.hidden = true;
    pendingQuoteText = '';
    if (copyQuoteLabel) copyQuoteLabel.textContent = '复制引用';
  }

  function isInsideProse(node) {
    if (!node) return false;
    var el = node.nodeType === 3 ? node.parentElement : node;
    if (!el || !el.closest) return false;
    if (el.closest('.pb-code-block__head, button, a.pb-scroll-next-card')) return false;
    return Boolean(el.closest('#pb-article-body, [data-scroll-stage-body]'));
  }

  function getValidSelection() {
    if (!window.getSelection) return null;
    var sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
    if (!isInsideProse(sel.anchorNode) || !isInsideProse(sel.focusNode)) return null;
    var text = String(sel.toString() || '').replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    var len = Array.from(text).length;
    if (len < 8 || len > 280) return null;
    return { text: text, range: sel.getRangeAt(0) };
  }

  function showPopoverForSelection() {
    if (!popover || modal.classList.contains('is-open')) {
      hidePopover();
      return;
    }
    var valid = getValidSelection();
    if (!valid) {
      hidePopover();
      return;
    }
    var rect = valid.range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      hidePopover();
      return;
    }
    pendingQuoteText = valid.text;
    popover.hidden = false;
    var pw = popover.offsetWidth || 190;
    var ph = popover.offsetHeight || 38;
    var left = Math.max(12, Math.min(window.innerWidth - pw - 12, rect.left + rect.width / 2 - pw / 2));
    var top = rect.top < 64
      ? Math.min(window.innerHeight - ph - 12, rect.bottom + 10)
      : rect.top - ph - 10;
    popover.style.left = Math.round(left) + 'px';
    popover.style.top = Math.round(top) + 'px';
  }

  function schedulePopoverCheck(delayMs) {
    if (selTimer) clearTimeout(selTimer);
    selTimer = setTimeout(function () {
      selTimer = null;
      showPopoverForSelection();
    }, delayMs);
  }

  if (popover) {
    popover.addEventListener('mousedown', function (e) {
      e.preventDefault();
    });

    document.addEventListener('mouseup', function (e) {
      if (popover.contains(e.target)) return;
      schedulePopoverCheck(16);
    });

    document.addEventListener('keyup', function (e) {
      if (e.key === 'Escape') {
        hidePopover();
        return;
      }
      schedulePopoverCheck(40);
    });

    document.addEventListener('selectionchange', function () {
      if (!popover.hidden) {
        if (!getValidSelection()) hidePopover();
      } else {
        schedulePopoverCheck(200);
      }
    });

    document.addEventListener('mousedown', function (e) {
      if (!popover.hidden && !popover.contains(e.target)) {
        hidePopover();
      }
    });

    window.addEventListener('scroll', hidePopover, { passive: true, capture: true });
    window.addEventListener('resize', hidePopover, { passive: true });
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-quote-share]')) {
      var quote = pendingQuoteText || (getValidSelection() || {}).text || '';
      if (!quote) return;
      if (window.getSelection) {
        try { window.getSelection().removeAllRanges(); } catch (err) {}
      }
      hidePopover();
      openModal('quote', quote);
      return;
    }
    if (e.target.closest('[data-quote-copy]')) {
      var q = pendingQuoteText || (getValidSelection() || {}).text || '';
      if (!q) return;
      var citation = '「' + q + '」\n—— 《' + (article.title || '') + '》 ' + (article.url || window.location.href);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(citation).then(function () {
          if (copyQuoteLabel) copyQuoteLabel.textContent = '已复制';
          if (copyFlashTimer) clearTimeout(copyFlashTimer);
          copyFlashTimer = setTimeout(function () {
            copyFlashTimer = null;
            hidePopover();
          }, 1100);
        }).catch(function () {});
      }
      return;
    }
    if (e.target.closest('[data-share-open]')) {
      hidePopover();
      openModal('article', '');
      return;
    }
    if (e.target.closest('[data-share-close]') || e.target === modal) {
      closeModal();
      return;
    }
    var modeBtn = e.target.closest('[data-share-mode]');
    if (modeBtn) {
      var nextMode = modeBtn.getAttribute('data-share-mode');
      if (nextMode === 'article' || (nextMode === 'quote' && activeQuote)) {
        cardMode = nextMode;
        syncStyleBtns();
        renderCard();
      }
      return;
    }
    var styleBtn = e.target.closest('[data-share-style]');
    if (styleBtn) {
      cardTheme = styleBtn.getAttribute('data-share-style');
      syncStyleBtns();
      renderCard();
      return;
    }
    if (e.target.closest('[data-share-copy-url]')) {
      var url = article.url || window.location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          setStatus('已复制规范链接，可直接粘贴分享');
        }).catch(function () {
          setStatus('当前环境不支持自动复制，请手动复制地址栏链接');
        });
      }
      return;
    }
    if (e.target.closest('[data-share-copy-img]')) {
      if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
        setStatus('当前浏览器不支持直接复制图片，请点击右侧下载 PNG');
        return;
      }
      canvas.toBlob(function (blob) {
        if (!blob) return;
        navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
          .then(function () { setStatus('高清分享卡片已复制到剪贴板'); })
          .catch(function () { setStatus('复制图片被浏览器拦截，请点击右侧下载 PNG'); });
      }, 'image/png');
      return;
    }
    if (e.target.closest('[data-share-download]')) {
      var link = document.createElement('a');
      link.download = (article.slug || 'article') + (cardMode === 'quote' ? '-quote.png' : '-card.png');
      link.href = canvas.toDataURL('image/png');
      link.click();
      setStatus(cardMode === 'quote' ? '已保存金句书摘卡 PNG' : '已保存分享卡片 PNG');
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal.classList.contains('is-open')) {
      closeModal();
    }
  });
})();
