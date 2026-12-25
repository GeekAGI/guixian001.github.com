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

  function renderCard() {
    var ctx = canvas.getContext('2d');
    var W = 960;
    var H = 1280;
    var isDark = cardTheme === 'dark';

    var bgOuter = isDark ? '#171614' : '#f6f2e8';
    var bgCard = isDark ? '#201e1b' : '#fdfbf5';
    var gridInk = isDark ? 'rgba(236,224,198,0.05)' : 'rgba(132,118,92,0.10)';
    var ink = isDark ? '#ece7dc' : '#221f1a';
    var secondary = isDark ? '#bbb2a2' : '#585146';
    var muted = isDark ? '#8d8475' : '#847b6c';
    var border = isDark ? 'rgba(236,224,198,0.16)' : 'rgba(98,86,65,0.18)';
    var accent = isDark ? '#d8ac5c' : '#b38230';
    var pillBg = isDark ? '#2b2722' : '#efe7d6';

    // Outer backdrop
    ctx.fillStyle = bgOuter;
    ctx.fillRect(0, 0, W, H);

    // Main paper sheet
    roundRect(ctx, 28, 28, W - 56, H - 56, 28);
    ctx.fillStyle = bgCard;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner subtle frame
    ctx.save();
    roundRect(ctx, 44, 44, W - 88, H - 88, 20);
    ctx.clip();
    ctx.strokeStyle = gridInk;
    ctx.lineWidth = 1;
    for (var gx = 44; gx < W - 44; gx += 32) {
      ctx.beginPath(); ctx.moveTo(gx, 44); ctx.lineTo(gx, H - 44); ctx.stroke();
    }
    for (var gy = 44; gy < H - 44; gy += 32) {
      ctx.beginPath(); ctx.moveTo(44, gy); ctx.lineTo(W - 44, gy); ctx.stroke();
    }
    ctx.restore();

    roundRect(ctx, 44, 44, W - 88, H - 88, 20);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Top Header Bar
    ctx.fillStyle = ink;
    ctx.font = '700 24px "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('✦  ' + (article.siteTitle || 'Guixian 的日常记录'), 84, 108);

    // Top-right category pill
    var badgeText = (article.vol || 'NOTE') + ' · ' + (article.category || '随笔');
    ctx.font = '600 20px "PingFang SC", "Noto Sans SC", sans-serif';
    var bw = ctx.measureText(badgeText).width + 36;
    roundRect(ctx, W - 84 - bw, 76, bw, 44, 22);
    ctx.fillStyle = pillBg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, W - 84 - bw / 2, 105);

    // Central 3D Book Cover
    drawCover(ctx, (W - 310) / 2, 158, 310, 412, isDark);

    // Article Title
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.font = '700 40px "Noto Serif SC", "Songti SC", Georgia, serif';
    var titleLines = wrapCJKText(ctx, article.title || '', W - 168, 2);
    var ty = 642;
    for (var ti = 0; ti < titleLines.length; ti++) {
      ctx.fillText(titleLines[ti], 84, ty + ti * 54);
    }

    // Excerpt
    var ey = ty + titleLines.length * 54 + 18;
    ctx.fillStyle = secondary;
    ctx.font = '400 26px "PingFang SC", "Noto Sans SC", sans-serif';
    var exLines = wrapCJKText(ctx, article.excerpt || '', W - 168, 3);
    for (var ei = 0; ei < exLines.length; ei++) {
      ctx.fillText(exLines[ei], 84, ey + ei * 40);
    }

    // Meta row
    var my = ey + Math.max(exLines.length, 1) * 40 + 26;
    ctx.fillStyle = muted;
    ctx.font = '500 22px "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.fillText(
      (article.author || 'Chen Guixian') + '  ·  ' + (article.date || '') + '  ·  ' + (article.readingTime || ''),
      84,
      my
    );

    // Divider with star
    var dy = 1020;
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(84, dy);
    ctx.lineTo(W / 2 - 28, dy);
    ctx.moveTo(W / 2 + 28, dy);
    ctx.lineTo(W - 84, dy);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.textAlign = 'center';
    ctx.font = '600 22px sans-serif';
    ctx.fillText('✦', W / 2, dy + 7);

    // Bottom Brand + URL Pill + QR Code
    ctx.textAlign = 'left';
    ctx.fillStyle = ink;
    ctx.font = '700 26px "Noto Serif SC", Georgia, serif';
    ctx.fillText(article.siteTitle || 'Guixian 的日常记录', 84, 1086);

    ctx.fillStyle = muted;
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
    ctx.fillStyle = pillBg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = secondary;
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
      ctx.strokeStyle = border;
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

      ctx.fillStyle = muted;
      ctx.font = '500 16px "PingFang SC", "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('扫码阅读全文', qx + qrSize / 2, qy + qrSize + 30);
    }
  }

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function openModal() {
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

  function syncStyleBtns() {
    modal.querySelectorAll('[data-share-style]').forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-share-style') === cardTheme);
    });
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-share-open]')) {
      openModal();
      return;
    }
    if (e.target.closest('[data-share-close]') || e.target === modal) {
      closeModal();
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
      link.download = (article.slug || 'article') + '-card.png';
      link.href = canvas.toDataURL('image/png');
      link.click();
      setStatus('已保存分享卡片 PNG');
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal.classList.contains('is-open')) {
      closeModal();
    }
  });
})();
