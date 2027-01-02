(function () {
  var modal = document.getElementById('pb-search-modal');
  var input = document.getElementById('pb-search-input');
  var resultsEl = document.getElementById('pb-search-results');
  var countEl = document.getElementById('pb-search-count');
  if (!modal || !input || !resultsEl) return;

  var indexCache = null;
  var loading = false;
  var activeIdx = -1;

  function openSearch() {
    modal.hidden = false;
    modal.classList.add('is-open');
    setTimeout(function () { input.focus(); }, 20);
    if (!indexCache && !loading) {
      loadIndex();
    } else if (indexCache) {
      render(input.value);
    }
  }

  function closeSearch() {
    modal.classList.remove('is-open');
    modal.hidden = true;
    activeIdx = -1;
  }

  function loadIndex() {
    loading = true;
    resultsEl.innerHTML = '<div class="pb-search-empty">正在加载全站索引…</div>';
    fetch('/index.json')
      .then(function (res) { return res.json(); })
      .then(function (data) {
        indexCache = Array.isArray(data) ? data : [];
        loading = false;
        render(input.value);
      })
      .catch(function () {
        loading = false;
        resultsEl.innerHTML = '<div class="pb-search-empty">索引加载失败，请稍后重试</div>';
      });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function highlightText(text, terms) {
    var safe = escapeHtml(text);
    if (!terms.length) return safe;
    var pattern = terms.map(escapeRegExp).filter(Boolean).join('|');
    if (!pattern) return safe;
    var re = new RegExp('(' + pattern + ')', 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  }

  function buildSnippet(doc, terms) {
    var source = doc.excerpt || doc.content || '';
    var content = doc.content || '';
    if (terms.length && content) {
      var lower = content.toLowerCase();
      var pos = -1;
      for (var i = 0; i < terms.length; i++) {
        var idx = lower.indexOf(terms[i]);
        if (idx !== -1 && (pos === -1 || idx < pos)) pos = idx;
      }
      if (pos !== -1) {
        var start = Math.max(0, pos - 30);
        var end = Math.min(content.length, pos + 90);
        source = (start > 0 ? '…' : '') + content.slice(start, end) + (end < content.length ? '…' : '');
      }
    }
    return highlightText(source, terms);
  }

  function scoreDoc(doc, terms) {
    var title = (doc.title || '').toLowerCase();
    var cat = (doc.category || '').toLowerCase();
    var tags = (doc.tags || []).join(' ').toLowerCase();
    var excerpt = (doc.excerpt || '').toLowerCase();
    var content = (doc.content || '').toLowerCase();

    var score = 0;
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      var hit = false;
      if (title.indexOf(t) !== -1) { score += 12; hit = true; }
      if (cat.indexOf(t) !== -1) { score += 6; hit = true; }
      if (tags.indexOf(t) !== -1) { score += 5; hit = true; }
      if (excerpt.indexOf(t) !== -1) { score += 3; hit = true; }
      if (content.indexOf(t) !== -1) { score += 1; hit = true; }
      if (!hit) return 0;
    }
    return score;
  }

  function render(rawQuery) {
    if (!indexCache) return;
    var query = (rawQuery || '').trim();
    activeIdx = -1;

    if (!query) {
      var posts = indexCache.filter(function (doc) { return doc.type !== 'bookmark'; });
      var postCount = posts.length;
      var bookmarkCount = indexCache.length - postCount;
      var recent = posts.slice(0, 6);
      if (countEl) {
        countEl.textContent = '共索引 ' + postCount + ' 篇文章' + (bookmarkCount ? ' · ' + bookmarkCount + ' 条收藏' : '');
      }
      resultsEl.innerHTML =
        '<div class="pb-search-group__title">推荐阅读 · 最近更新</div>' +
        recent.map(function (doc) {
          return (
            '<a class="pb-search-item" href="' + escapeHtml(doc.url) + '" role="option">' +
              '<div>' +
                '<div class="pb-search-item__title">' + escapeHtml(doc.title) + '</div>' +
                '<div class="pb-search-item__snippet">' + escapeHtml(doc.excerpt || '') + '</div>' +
              '</div>' +
              '<span class="pb-search-item__meta">' + escapeHtml(doc.category) + ' · ' + escapeHtml(doc.date) + '</span>' +
            '</a>'
          );
        }).join('');
      return;
    }

    var terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    var scored = [];
    for (var i = 0; i < indexCache.length; i++) {
      var doc = indexCache[i];
      var s = scoreDoc(doc, terms);
      if (s > 0) scored.push({ doc: doc, score: s });
    }
    scored.sort(function (a, b) { return b.score - a.score; });

    if (countEl) countEl.textContent = '找到 ' + scored.length + ' 条相关结果';

    if (!scored.length) {
      resultsEl.innerHTML = '<div class="pb-search-empty">未找到匹配「' + escapeHtml(query) + '」的内容，试试换个关键词</div>';
      return;
    }

    // Group top 24 hits by category
    var groups = {};
    var groupOrder = [];
    scored.slice(0, 24).forEach(function (entry) {
      var cat = entry.doc.category || '其他';
      if (!groups[cat]) {
        groups[cat] = [];
        groupOrder.push(cat);
      }
      groups[cat].push(entry.doc);
    });

    resultsEl.innerHTML = groupOrder.map(function (cat) {
      var itemsHtml = groups[cat].map(function (doc) {
        return (
          '<a class="pb-search-item" href="' + escapeHtml(doc.url) + '" role="option">' +
            '<div>' +
              '<div class="pb-search-item__title">' + highlightText(doc.title, terms) + '</div>' +
              '<div class="pb-search-item__snippet">' + buildSnippet(doc, terms) + '</div>' +
            '</div>' +
            '<span class="pb-search-item__meta">' + escapeHtml(doc.date) + '</span>' +
          '</a>'
        );
      }).join('');
      return '<div class="pb-search-group__title">' + escapeHtml(cat) + ' (' + groups[cat].length + ')</div>' + itemsHtml;
    }).join('');
  }

  function moveSelection(delta) {
    var items = resultsEl.querySelectorAll('.pb-search-item');
    if (!items.length) return;
    activeIdx = (activeIdx + delta + items.length) % items.length;
    items.forEach(function (el, idx) {
      el.classList.toggle('is-selected', idx === activeIdx);
    });
    items[activeIdx].scrollIntoView({ block: 'nearest' });
  }

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-search-trigger]')) {
      openSearch();
      return;
    }
    if (e.target.closest('[data-search-close]') || e.target === modal) {
      closeSearch();
      return;
    }
    if (e.target.closest('#pb-search-results .pb-search-item')) {
      closeSearch();
    }
  });

  input.addEventListener('input', function () {
    render(input.value);
  });

  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (modal.classList.contains('is-open')) closeSearch();
      else openSearch();
      return;
    }

    if (e.key === '/' && !modal.classList.contains('is-open')) {
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && !(document.activeElement && document.activeElement.isContentEditable)) {
        e.preventDefault();
        openSearch();
        return;
      }
    }

    if (!modal.classList.contains('is-open')) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      closeSearch();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveSelection(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveSelection(-1);
    } else if (e.key === 'Enter') {
      var items = resultsEl.querySelectorAll('.pb-search-item');
      var target = activeIdx >= 0 ? items[activeIdx] : items[0];
      if (target && target.href) {
        e.preventDefault();
        closeSearch();
        window.location.href = target.href;
      }
    }
  });
})();
