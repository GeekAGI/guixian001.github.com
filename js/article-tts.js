(function () {
  var bodyEl = document.getElementById('pb-article-body');
  var bar = document.getElementById('pb-tts-bar');
  var toggleBtn = document.querySelector('[data-tts-toggle]');
  var dataEl = document.getElementById('pb-article-data');
  if (!bodyEl || !bar || !toggleBtn || !dataEl) return;

  var article = {};
  try {
    article = JSON.parse(dataEl.textContent || '{}');
    if (typeof article === 'string') article = JSON.parse(article);
  } catch (e) {
    return;
  }

  var audioEl = document.getElementById('pb-tts-audio');
  var hasAudio = Boolean(article.audio && audioEl);
  var synth = window.speechSynthesis;
  var supportsSpeech = typeof synth !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';

  if (!hasAudio && !supportsSpeech) {
    toggleBtn.hidden = true;
    return;
  }

  var btnLabel = toggleBtn.querySelector('[data-tts-btn-label]');
  var playBtn = bar.querySelector('[data-tts-play]');
  var prevBtn = bar.querySelector('[data-tts-prev]');
  var nextBtn = bar.querySelector('[data-tts-next]');
  var locateBtn = bar.querySelector('[data-tts-locate]');
  var snippetEl = bar.querySelector('[data-tts-snippet]');
  var counterEl = bar.querySelector('[data-tts-counter]');
  var rangeEl = bar.querySelector('[data-tts-range]');
  var rateBtn = bar.querySelector('[data-tts-rate]');
  var settingsBtn = bar.querySelector('[data-tts-settings]');
  var closeBtn = bar.querySelector('[data-tts-close]');
  var popover = document.getElementById('pb-tts-popover');
  var modeBadge = bar.querySelector('[data-tts-mode-badge]');
  var speechOnly = bar.querySelector('[data-tts-speech-only]');
  var audioSwitchWrap = bar.querySelector('[data-tts-audio-switch]');
  var switchModeBtn = bar.querySelector('[data-tts-switch-mode]');
  var voiceSelect = document.getElementById('pb-tts-voice');
  var skipCodeInput = document.getElementById('pb-tts-skip-code');
  var autoScrollInput = document.getElementById('pb-tts-auto-scroll');

  if (hasAudio && !supportsSpeech && audioSwitchWrap) {
    audioSwitchWrap.hidden = true;
  }

  var RATES = [0.85, 1, 1.25, 1.5, 1.75, 2];

  function getStorage(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function setStorage(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }

  function normalizeRate(val) {
    var num = parseFloat(val);
    if (RATES.indexOf(num) !== -1) return num;
    return 1;
  }

  function formatRate(val) {
    if (val === 1) return '1.0x';
    if (val === 2) return '2.0x';
    return val + 'x';
  }

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) return '00:00';
    var total = Math.floor(sec);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    var mm = m < 10 ? '0' + m : String(m);
    var ss = s < 10 ? '0' + s : String(s);
    if (h > 0) return h + ':' + mm + ':' + ss;
    return mm + ':' + ss;
  }

  /* Preferences */
  var savedRate = normalizeRate(getStorage('pb-tts-rate'));
  var savedVoiceURI = getStorage('pb-tts-voice') || '';
  var skipCode = getStorage('pb-tts-skip-code') !== '0';
  var autoScroll = getStorage('pb-tts-auto-scroll') !== '0';

  if (skipCodeInput) skipCodeInput.checked = skipCode;
  if (autoScrollInput) autoScrollInput.checked = autoScroll;

  /* State */
  var mode = hasAudio ? 'audio' : 'speech';
  var isBarOpen = false;
  var isPlaying = false;
  var isPaused = false;
  var isSeeking = false;
  var playbackToken = 0;
  var pendingSpeakTimer = null;
  var currentUtterance = null;
  var segments = [];
  var segmentsDirty = true;
  var segIdx = 0;
  var chunkIdx = 0;
  var activeEl = null;
  var rankedVoices = [];
  var audioErrorMsg = '';
  var speechStatusMsg = '';

  /* --------------------------------------------------------------------------
     Text Cleaning & Chunking
     -------------------------------------------------------------------------- */
  var ALWAYS_SKIP_TAGS = {
    SCRIPT: 1,
    STYLE: 1,
    NOSCRIPT: 1,
    SVG: 1,
    CANVAS: 1,
    IFRAME: 1,
    AUDIO: 1,
    VIDEO: 1,
    HR: 1
  };

  var BLOCK_TAGS = {
    P: 1,
    UL: 1,
    OL: 1,
    BLOCKQUOTE: 1,
    PRE: 1,
    TABLE: 1,
    DIV: 1,
    SECTION: 1,
    H1: 1,
    H2: 1,
    H3: 1,
    H4: 1,
    H5: 1,
    H6: 1
  };

  var HEADING_TAGS = { H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1 };

  function hasClass(el, cls) {
    return el && el.classList && el.classList.contains(cls);
  }

  function isCodeContainer(el) {
    if (!el || el.nodeType !== 1) return false;
    return hasClass(el, 'pb-code-block') || hasClass(el, 'highlight') || el.tagName === 'PRE';
  }

  function cleanSpeakText(str) {
    if (!str) return '';
    var text = String(str)
      .replace(/https?:\/\/[^\s\u4e00-\u9fff]+/gi, ' ')
      .replace(/[✦↗→←↑↓─═•·]+/g, ' ')
      .replace(/-{3,}|={3,}/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!/[\u4e00-\u9fffA-Za-z0-9]/.test(text)) return '';
    return text;
  }

  function extractReadableText(node) {
    if (!node) return '';
    if (node.nodeType === 3) return node.nodeValue || '';
    if (node.nodeType !== 1) return '';

    var tag = node.tagName;
    if (ALWAYS_SKIP_TAGS[tag] || tag === 'IMG' || tag === 'PRE') return '';
    if (hasClass(node, 'pb-code-block') || hasClass(node, 'pb-code-block__head')) return '';

    if (tag === 'A') {
      var linkText = (node.textContent || '').trim();
      if (/^https?:\/\/\S+$/i.test(linkText)) return '';
    }

    var out = '';
    for (var i = 0; i < node.childNodes.length; i++) {
      out += extractReadableText(node.childNodes[i]);
    }
    return out;
  }

  function extractCodeText(el) {
    if (!el) return '';
    var codeNode = el.querySelector('code');
    if (codeNode) return cleanSpeakText(codeNode.textContent || '');
    var clone = el.cloneNode(true);
    clone.querySelectorAll('.pb-code-block__head').forEach(function (h) {
      h.remove();
    });
    return cleanSpeakText(clone.textContent || '');
  }

  function splitByDelimiter(str, regex, maxLen) {
    var parts = str.match(regex) || [str];
    var chunks = [];
    var current = '';
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!part) continue;
      if (part.length > maxLen) {
        if (current) {
          chunks.push(current.trim());
          current = '';
        }
        for (var j = 0; j < part.length; j += maxLen) {
          var slice = part.slice(j, j + maxLen).trim();
          if (slice) chunks.push(slice);
        }
      } else if (current.length + part.length > maxLen) {
        if (current.trim()) chunks.push(current.trim());
        current = part;
      } else {
        current += part;
      }
    }
    if (current.trim()) chunks.push(current.trim());
    return chunks;
  }

  function splitIntoChunks(text, maxLen) {
    var limit = maxLen || 140;
    var cleaned = String(text || '').trim();
    if (!cleaned) return [];
    if (cleaned.length <= limit) return [cleaned];

    var sentences = cleaned.match(/[^。！？；.!?;…]+[。！？；.!?;…]*|[。！？；.!?;…]+/g) || [cleaned];
    var result = [];
    var buf = '';

    for (var i = 0; i < sentences.length; i++) {
      var sent = sentences[i].trim();
      if (!sent) continue;
      if (sent.length > limit) {
        if (buf.trim()) {
          result.push(buf.trim());
          buf = '';
        }
        var sub = splitByDelimiter(sent, /[^，、,：:\s]+[，、,：:\s]*|[，、,：:\s]+/g, limit);
        for (var k = 0; k < sub.length; k++) {
          result.push(sub[k]);
        }
      } else if (buf.length + sent.length > limit) {
        if (buf.trim()) result.push(buf.trim());
        buf = sent;
      } else {
        buf += sent;
      }
    }
    if (buf.trim()) result.push(buf.trim());
    return result;
  }

  function makeSegment(el, rawText) {
    var text = cleanSpeakText(rawText);
    if (!text) return null;
    var chunks = splitIntoChunks(text, 140);
    if (!chunks.length) return null;
    return { el: el, text: text, chunks: chunks };
  }

  function collectSegments(shouldSkipCode) {
    var list = [];

    function push(el, rawText) {
      var seg = makeSegment(el, rawText);
      if (seg) list.push(seg);
    }

    var titleEl = document.querySelector('.pb-article-head__title');
    if (titleEl) push(titleEl, extractReadableText(titleEl));

    var descEl = document.querySelector('.pb-article-head__desc');
    if (descEl) push(descEl, extractReadableText(descEl));

    function walk(node) {
      if (!node || node.nodeType !== 1) return;
      var tag = node.tagName;
      if (ALWAYS_SKIP_TAGS[tag] || hasClass(node, 'pb-code-block__head')) return;

      if (isCodeContainer(node)) {
        if (!shouldSkipCode) {
          push(node, extractCodeText(node));
        }
        return;
      }

      if (HEADING_TAGS[tag] || tag === 'P') {
        push(node, extractReadableText(node));
        return;
      }

      if (tag === 'LI') {
        var inlineText = '';
        var nestedBlocks = [];
        for (var i = 0; i < node.childNodes.length; i++) {
          var child = node.childNodes[i];
          if (child.nodeType === 1 && (BLOCK_TAGS[child.tagName] || isCodeContainer(child))) {
            nestedBlocks.push(child);
          } else {
            inlineText += extractReadableText(child);
          }
        }
        push(node, inlineText);
        for (var j = 0; j < nestedBlocks.length; j++) {
          walk(nestedBlocks[j]);
        }
        return;
      }

      if (tag === 'TR') {
        var cells = [];
        for (var c = 0; c < node.children.length; c++) {
          var cell = node.children[c];
          if (cell.tagName === 'TH' || cell.tagName === 'TD') {
            var cellText = cleanSpeakText(extractReadableText(cell));
            if (cellText) cells.push(cellText);
          }
        }
        if (cells.length) push(node, cells.join('，'));
        return;
      }

      for (var n = 0; n < node.children.length; n++) {
        walk(node.children[n]);
      }
    }

    for (var i = 0; i < bodyEl.children.length; i++) {
      walk(bodyEl.children[i]);
    }

    return list;
  }

  function ensureSegments() {
    if (!segmentsDirty) return;
    segments = collectSegments(skipCode);
    segmentsDirty = false;
    if (segIdx >= segments.length) {
      segIdx = 0;
      chunkIdx = 0;
    }
  }

  /* --------------------------------------------------------------------------
     Voice Selection
     -------------------------------------------------------------------------- */
  function scoreVoice(v) {
    var lang = (v.lang || '').toLowerCase();
    var name = v.name || '';
    var score = 0;
    if (lang.indexOf('zh') === 0) {
      score += 1000;
      if (lang === 'zh-cn' || lang === 'zh_cn' || lang === 'cmn-hans-cn') score += 120;
      if (lang === 'zh-tw' || lang === 'zh-hk') score += 60;
    }
    if (/xiaoxiao/i.test(name)) score += 300;
    else if (/yunxi/i.test(name)) score += 280;
    else if (/yunyang/i.test(name)) score += 260;
    else if (/xiaoyi/i.test(name)) score += 240;
    else if (/tingting/i.test(name)) score += 200;
    else if (/sinji|meijia/i.test(name)) score += 180;
    else if (/google\s*普通话/i.test(name)) score += 160;
    if (/natural|neural|online/i.test(name)) score += 40;
    if (v.localService) score += 10;
    return score;
  }

  function populateVoices() {
    if (!supportsSpeech || !voiceSelect) return;
    var raw = [];
    try { raw = synth.getVoices() || []; } catch (e) { raw = []; }
    if (!raw.length) return;

    rankedVoices = raw.slice().sort(function (a, b) {
      var diff = scoreVoice(b) - scoreVoice(a);
      if (diff !== 0) return diff;
      return (a.name || '').localeCompare(b.name || '');
    });

    var prevVal = savedVoiceURI;
    voiceSelect.innerHTML = '';

    var matched = false;
    for (var i = 0; i < rankedVoices.length; i++) {
      var v = rankedVoices[i];
      var opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = v.name + (v.lang ? ' (' + v.lang + ')' : '');
      if (prevVal && v.voiceURI === prevVal) matched = true;
      voiceSelect.appendChild(opt);
    }

    if (matched) {
      voiceSelect.value = prevVal;
    } else if (rankedVoices.length) {
      voiceSelect.value = rankedVoices[0].voiceURI;
    }
  }

  function getSelectedVoice() {
    if (!rankedVoices.length) populateVoices();
    var targetURI = (voiceSelect && voiceSelect.value) || savedVoiceURI;
    if (targetURI) {
      for (var i = 0; i < rankedVoices.length; i++) {
        if (rankedVoices[i].voiceURI === targetURI) return rankedVoices[i];
      }
    }
    return rankedVoices[0] || null;
  }

  if (supportsSpeech) {
    populateVoices();
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', populateVoices);
    } else {
      synth.onvoiceschanged = populateVoices;
    }
  }

  /* --------------------------------------------------------------------------
     Highlighting & Auto-Scroll
     -------------------------------------------------------------------------- */
  function clearHighlight() {
    if (activeEl) {
      activeEl.classList.remove('pb-tts-active');
      activeEl = null;
    }
  }

  function getTopOffset() {
    var header = document.querySelector('.pb-header');
    var tuner = document.querySelector('.pb-tuner');
    var h = header ? header.offsetHeight : 64;
    var t = tuner ? tuner.offsetHeight + 10 : 0;
    return h + t + 20;
  }

  function scrollToElement(el, force) {
    if (!el) return;
    var rect = el.getBoundingClientRect();
    var topBound = getTopOffset();
    var barHeight = bar.hidden ? 0 : bar.offsetHeight + 24;
    var bottomBound = window.innerHeight - barHeight - 24;
    if (force || rect.top < topBound || rect.bottom > bottomBound) {
      var targetTop = rect.top + window.scrollY - Math.max(topBound, window.innerHeight * 0.3);
      window.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }

  function setHighlight(el, shouldScroll) {
    if (activeEl === el) return;
    clearHighlight();
    if (el) {
      el.classList.add('pb-tts-active');
      activeEl = el;
      if (shouldScroll && autoScroll) {
        scrollToElement(el, false);
      }
    }
  }

  /* --------------------------------------------------------------------------
     UI Synchronization
     -------------------------------------------------------------------------- */
  function setPopoverOpen(open) {
    if (!popover || !settingsBtn) return;
    popover.hidden = !open;
    settingsBtn.setAttribute('aria-expanded', String(open));
  }

  function getSnippetText() {
    if (mode === 'audio') {
      if (audioErrorMsg) return audioErrorMsg;
      return article.title || '文章音频';
    }
    if (speechStatusMsg) return speechStatusMsg;
    if (!segments.length) return '本文暂无可朗读文本';
    var seg = segments[segIdx] || segments[0];
    return seg ? seg.text : '准备朗读本文…';
  }

  function syncUI() {
    document.body.classList.toggle('has-tts-bar', isBarOpen);
    bar.hidden = !isBarOpen;
    bar.dataset.mode = mode;
    bar.classList.toggle('is-playing', isPlaying);

    toggleBtn.classList.toggle('is-playing', isPlaying);
    toggleBtn.setAttribute('aria-expanded', String(isBarOpen));

    if (btnLabel) {
      if (isPlaying) btnLabel.textContent = '暂停';
      else if (isBarOpen && isPaused) btnLabel.textContent = '继续';
      else btnLabel.textContent = mode === 'audio' ? '听音频' : '朗读';
    }

    if (playBtn) {
      playBtn.setAttribute('aria-label', isPlaying ? '暂停' : '播放');
    }

    if (rateBtn) {
      rateBtn.textContent = formatRate(savedRate);
    }

    if (modeBadge) {
      modeBadge.textContent = mode === 'audio' ? '文章音频' : '浏览器语音';
    }

    if (speechOnly) {
      speechOnly.hidden = mode === 'audio';
    }

    if (switchModeBtn) {
      switchModeBtn.textContent = mode === 'audio' ? '切换为浏览器逐段朗读' : '切回文章音频';
    }

    if (prevBtn) {
      var prevLabel = mode === 'audio' ? '后退 15 秒' : '上一段';
      prevBtn.setAttribute('aria-label', prevLabel);
      prevBtn.setAttribute('title', prevLabel);
    }

    if (nextBtn) {
      var nextLabel = mode === 'audio' ? '前进 15 秒' : '下一段';
      nextBtn.setAttribute('aria-label', nextLabel);
      nextBtn.setAttribute('title', nextLabel);
    }

    if (snippetEl) {
      snippetEl.textContent = getSnippetText();
    }

    if (locateBtn) {
      locateBtn.disabled = mode === 'audio' || !activeEl;
    }

    if (mode === 'audio' && audioEl) {
      var dur = isFinite(audioEl.duration) ? audioEl.duration : 0;
      var cur = isFinite(audioEl.currentTime) ? audioEl.currentTime : 0;
      if (counterEl) counterEl.textContent = formatTime(cur) + ' / ' + formatTime(dur);
      if (rangeEl && !isSeeking) {
        rangeEl.max = dur > 0 ? String(Math.floor(dur)) : '100';
        rangeEl.value = dur > 0 ? String(Math.floor(cur)) : '0';
      }
    } else {
      var total = segments.length;
      var displayIdx = total > 0 ? Math.min(total, segIdx + 1) : 0;
      if (counterEl) counterEl.textContent = displayIdx + ' / ' + total;
      if (rangeEl && !isSeeking) {
        rangeEl.max = total > 0 ? String(total - 1) : '0';
        rangeEl.value = total > 0 ? String(Math.min(total - 1, segIdx)) : '0';
      }
    }
  }

  /* --------------------------------------------------------------------------
     Speech Engine (Cancel + Chunk Bookmark)
     -------------------------------------------------------------------------- */
  function cancelSpeech() {
    playbackToken += 1;
    if (pendingSpeakTimer) {
      clearTimeout(pendingSpeakTimer);
      pendingSpeakTimer = null;
    }
    currentUtterance = null;
    if (supportsSpeech) {
      try { synth.cancel(); } catch (e) {}
    }
  }

  function speakCurrentChunk(preferSync) {
    if (!supportsSpeech) return;
    ensureSegments();
    if (!segments.length) {
      isPlaying = false;
      isPaused = false;
      speechStatusMsg = '本文暂无可朗读文本';
      syncUI();
      return;
    }

    if (segIdx < 0) segIdx = 0;
    if (segIdx >= segments.length) {
      segIdx = 0;
      chunkIdx = 0;
    }

    var seg = segments[segIdx];
    if (chunkIdx < 0 || chunkIdx >= seg.chunks.length) chunkIdx = 0;

    speechStatusMsg = '';
    var text = seg.chunks[chunkIdx];
    var isBusy = synth.speaking || synth.pending;

    cancelSpeech();
    var token = playbackToken;

    isPlaying = true;
    isPaused = false;
    setHighlight(seg.el, true);
    syncUI();

    function launch() {
      if (token !== playbackToken) return;
      var utter = new window.SpeechSynthesisUtterance(text);
      var voice = getSelectedVoice();
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang || 'zh-CN';
      } else {
        utter.lang = 'zh-CN';
      }
      utter.rate = savedRate;

      utter.onend = function () {
        if (token !== playbackToken) return;
        currentUtterance = null;
        var curSeg = segments[segIdx];
        if (curSeg && chunkIdx + 1 < curSeg.chunks.length) {
          chunkIdx += 1;
          speakCurrentChunk(false);
        } else if (segIdx + 1 < segments.length) {
          segIdx += 1;
          chunkIdx = 0;
          speakCurrentChunk(false);
        } else {
          isPlaying = false;
          isPaused = false;
          segIdx = 0;
          chunkIdx = 0;
          clearHighlight();
          speechStatusMsg = '朗读已完成';
          syncUI();
        }
      };

      utter.onerror = function (ev) {
        if (token !== playbackToken) return;
        currentUtterance = null;
        var err = ev && ev.error ? ev.error : '';
        if (err === 'canceled' || err === 'interrupted') return;
        isPlaying = false;
        isPaused = true;
        speechStatusMsg = '语音朗读暂停（' + (err || '请重试') + '）';
        syncUI();
      };

      currentUtterance = utter;
      try {
        synth.speak(utter);
      } catch (e) {
        currentUtterance = null;
        isPlaying = false;
        isPaused = true;
        speechStatusMsg = '语音引擎启动失败，请重试';
        syncUI();
      }
    }

    if (preferSync && !isBusy) {
      launch();
    } else if (isBusy) {
      pendingSpeakTimer = setTimeout(function () {
        pendingSpeakTimer = null;
        launch();
      }, 50);
    } else {
      launch();
    }
  }

  function pauseSpeech() {
    cancelSpeech();
    isPlaying = false;
    isPaused = true;
    syncUI();
  }

  /* --------------------------------------------------------------------------
     Audio Engine + Media Session
     -------------------------------------------------------------------------- */
  function setupMediaSession() {
    if (!hasAudio || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new window.MediaMetadata({
        title: article.title || document.title,
        artist: article.author || '',
        album: article.siteTitle || ''
      });
      navigator.mediaSession.setActionHandler('play', function () { startAudio(); });
      navigator.mediaSession.setActionHandler('pause', function () { pauseAudio(); });
      navigator.mediaSession.setActionHandler('seekbackward', function (d) {
        seekAudioBy(-(d && d.seekOffset ? d.seekOffset : 15));
      });
      navigator.mediaSession.setActionHandler('seekforward', function (d) {
        seekAudioBy(d && d.seekOffset ? d.seekOffset : 15);
      });
      navigator.mediaSession.setActionHandler('seekto', function (d) {
        if (d && typeof d.seekTime === 'number' && isFinite(d.seekTime)) {
          audioEl.currentTime = d.seekTime;
          syncUI();
        }
      });
    } catch (e) {}
  }

  function startAudio() {
    if (!audioEl) return;
    audioErrorMsg = '';
    audioEl.playbackRate = savedRate;
    setupMediaSession();
    var p = audioEl.play();
    if (p && typeof p.then === 'function') {
      p.then(function () {
        isPlaying = true;
        isPaused = false;
        syncUI();
      }).catch(function () {
        isPlaying = false;
        isPaused = true;
        audioErrorMsg = '音频未能自动播放，请再点一次播放';
        syncUI();
      });
    } else {
      isPlaying = true;
      isPaused = false;
      syncUI();
    }
  }

  function pauseAudio() {
    if (!audioEl) return;
    try { audioEl.pause(); } catch (e) {}
    isPlaying = false;
    isPaused = true;
    syncUI();
  }

  function seekAudioBy(delta) {
    if (!audioEl) return;
    var dur = isFinite(audioEl.duration) ? audioEl.duration : 0;
    var nextTime = Math.max(0, (audioEl.currentTime || 0) + delta);
    if (dur > 0) nextTime = Math.min(dur, nextTime);
    audioEl.currentTime = nextTime;
    syncUI();
  }

  if (audioEl) {
    audioEl.addEventListener('loadedmetadata', syncUI);
    audioEl.addEventListener('timeupdate', syncUI);
    audioEl.addEventListener('play', function () {
      if (mode !== 'audio') return;
      isPlaying = true;
      isPaused = false;
      syncUI();
    });
    audioEl.addEventListener('pause', function () {
      if (mode !== 'audio') return;
      isPlaying = false;
      isPaused = true;
      syncUI();
    });
    audioEl.addEventListener('ended', function () {
      if (mode !== 'audio') return;
      isPlaying = false;
      isPaused = false;
      audioEl.currentTime = 0;
      syncUI();
    });
    audioEl.addEventListener('error', function () {
      if (mode !== 'audio') return;
      isPlaying = false;
      isPaused = true;
      audioErrorMsg = supportsSpeech
        ? '音频加载失败，点设置可切换浏览器朗读'
        : '音频加载失败，请检查网络或地址';
      syncUI();
    });
  }

  /* --------------------------------------------------------------------------
     Unified Controls
     -------------------------------------------------------------------------- */
  function startPlayback() {
    isBarOpen = true;
    if (mode === 'audio') {
      startAudio();
    } else {
      speakCurrentChunk(true);
    }
  }

  function pausePlayback() {
    if (mode === 'audio') {
      pauseAudio();
    } else {
      pauseSpeech();
    }
  }

  function stopAndClose() {
    cancelSpeech();
    if (audioEl) {
      try { audioEl.pause(); } catch (e) {}
    }
    isPlaying = false;
    isPaused = false;
    isBarOpen = false;
    speechStatusMsg = '';
    setPopoverOpen(false);
    clearHighlight();
    syncUI();
  }

  function jumpToSegment(index) {
    ensureSegments();
    if (!segments.length) return;
    segIdx = Math.max(0, Math.min(segments.length - 1, index));
    chunkIdx = 0;
    speechStatusMsg = '';
    if (isPlaying) {
      speakCurrentChunk(true);
    } else {
      setHighlight(segments[segIdx].el, true);
      syncUI();
    }
  }

  toggleBtn.addEventListener('click', function () {
    if (!isBarOpen) {
      startPlayback();
    } else if (isPlaying) {
      pausePlayback();
    } else {
      startPlayback();
    }
  });

  if (playBtn) {
    playBtn.addEventListener('click', function () {
      if (isPlaying) pausePlayback();
      else startPlayback();
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', function () {
      if (mode === 'audio') {
        seekAudioBy(-15);
      } else {
        jumpToSegment(segIdx - 1);
      }
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', function () {
      if (mode === 'audio') {
        seekAudioBy(15);
      } else {
        jumpToSegment(segIdx + 1);
      }
    });
  }

  if (locateBtn) {
    locateBtn.addEventListener('click', function () {
      if (mode === 'speech' && activeEl) {
        scrollToElement(activeEl, true);
      }
    });
  }

  if (rangeEl) {
    rangeEl.addEventListener('input', function () {
      isSeeking = true;
      var val = parseInt(rangeEl.value, 10) || 0;
      if (mode === 'audio' && audioEl) {
        var dur = isFinite(audioEl.duration) ? audioEl.duration : 0;
        if (counterEl) counterEl.textContent = formatTime(val) + ' / ' + formatTime(dur);
      } else {
        ensureSegments();
        var total = segments.length;
        if (counterEl) counterEl.textContent = (total > 0 ? val + 1 : 0) + ' / ' + total;
        if (snippetEl && segments[val]) snippetEl.textContent = segments[val].text;
      }
    });

    rangeEl.addEventListener('change', function () {
      var val = parseInt(rangeEl.value, 10) || 0;
      isSeeking = false;
      if (mode === 'audio' && audioEl) {
        audioEl.currentTime = val;
        syncUI();
      } else {
        jumpToSegment(val);
      }
    });
  }

  if (rateBtn) {
    rateBtn.addEventListener('click', function () {
      var idx = RATES.indexOf(savedRate);
      savedRate = RATES[(idx + 1) % RATES.length];
      setStorage('pb-tts-rate', String(savedRate));
      if (mode === 'audio' && audioEl) {
        audioEl.playbackRate = savedRate;
        syncUI();
      } else if (isPlaying) {
        speakCurrentChunk(true);
      } else {
        syncUI();
      }
    });
  }

  if (settingsBtn && popover) {
    settingsBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      setPopoverOpen(popover.hidden);
    });
  }

  if (closeBtn) {
    closeBtn.addEventListener('click', stopAndClose);
  }

  if (voiceSelect) {
    voiceSelect.addEventListener('change', function () {
      savedVoiceURI = voiceSelect.value || '';
      setStorage('pb-tts-voice', savedVoiceURI);
      if (mode === 'speech' && isPlaying) {
        speakCurrentChunk(true);
      }
    });
  }

  if (skipCodeInput) {
    skipCodeInput.addEventListener('change', function () {
      var prevEl = activeEl;
      skipCode = skipCodeInput.checked;
      setStorage('pb-tts-skip-code', skipCode ? '1' : '0');
      segmentsDirty = true;
      ensureSegments();
      if (prevEl) {
        var found = -1;
        for (var i = 0; i < segments.length; i++) {
          if (segments[i].el === prevEl) {
            found = i;
            break;
          }
        }
        segIdx = found !== -1 ? found : 0;
      } else {
        segIdx = 0;
      }
      chunkIdx = 0;
      if (mode === 'speech' && isPlaying) {
        speakCurrentChunk(true);
      } else {
        if (segments[segIdx] && isBarOpen) setHighlight(segments[segIdx].el, false);
        else clearHighlight();
        syncUI();
      }
    });
  }

  if (autoScrollInput) {
    autoScrollInput.addEventListener('change', function () {
      autoScroll = autoScrollInput.checked;
      setStorage('pb-tts-auto-scroll', autoScroll ? '1' : '0');
    });
  }

  if (switchModeBtn) {
    switchModeBtn.addEventListener('click', function () {
      var wasPlaying = isPlaying;
      cancelSpeech();
      if (audioEl) {
        try { audioEl.pause(); } catch (e) {}
      }
      isPlaying = false;
      isPaused = false;
      clearHighlight();
      audioErrorMsg = '';
      speechStatusMsg = '';

      if (mode === 'audio' && supportsSpeech) {
        mode = 'speech';
        ensureSegments();
        segIdx = 0;
        chunkIdx = 0;
      } else if (hasAudio) {
        mode = 'audio';
      }

      syncUI();
      if (wasPlaying) startPlayback();
    });
  }

  document.addEventListener('click', function (e) {
    if (popover && !popover.hidden && !popover.contains(e.target) && !e.target.closest('[data-tts-settings]')) {
      setPopoverOpen(false);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && popover && !popover.hidden) {
      setPopoverOpen(false);
    }
  });

  function cleanup() {
    cancelSpeech();
    if (audioEl) {
      try { audioEl.pause(); } catch (e) {}
    }
  }

  window.addEventListener('beforeunload', cleanup);
  window.addEventListener('pagehide', cleanup);

  syncUI();
})();
