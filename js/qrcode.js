/* Lightweight QR Code Generator (Byte Mode, Error Correction Level M, Versions 1-12) */
(function (rootScope) {
  // GF(256) with primitive polynomial 0x11d
  var EXP = new Array(512);
  var LOG = new Array(256);
  (function initGF() {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) {
      EXP[j] = EXP[j - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    var poly = [1];
    for (var i = 0; i < degree; i++) {
      var next = new Array(poly.length + 1).fill(0);
      var factor = EXP[i];
      for (var j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsEncode(data, ecCount) {
    var gen = rsGeneratorPoly(ecCount);
    var res = data.slice();
    for (var i = 0; i < ecCount; i++) res.push(0);
    for (var k = 0; k < data.length; k++) {
      var coef = res[k];
      if (coef !== 0) {
        for (var j = 0; j < gen.length; j++) {
          res[k + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // Version tables for Error Correction Level M (1..12)
  // [totalCodewords, ecPerBlock, g1Blocks, g1DataCw, g2Blocks, g2DataCw]
  var VER_M = {
    1:  [26,  10, 1, 16, 0, 0],
    2:  [44,  16, 1, 28, 0, 0],
    3:  [70,  26, 1, 44, 0, 0],
    4:  [100, 18, 2, 32, 0, 0],
    5:  [134, 24, 2, 43, 0, 0],
    6:  [172, 16, 4, 27, 0, 0],
    7:  [196, 18, 4, 31, 0, 0],
    8:  [242, 22, 2, 38, 2, 39],
    9:  [292, 22, 3, 36, 2, 37],
    10: [346, 26, 4, 43, 1, 44],
    11: [404, 30, 1, 50, 4, 51],
    12: [466, 22, 6, 36, 2, 37]
  };

  var ALIGN_POS = {
    1: [],
    2: [6, 18],
    3: [6, 22],
    4: [6, 26],
    5: [6, 30],
    6: [6, 34],
    7: [6, 22, 38],
    8: [6, 24, 42],
    9: [6, 26, 46],
    10: [6, 28, 50],
    11: [6, 30, 54],
    12: [6, 32, 58]
  };

  function toUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(str));
    }
    var utf8 = unescape(encodeURIComponent(str));
    var out = [];
    for (var i = 0; i < utf8.length; i++) out.push(utf8.charCodeAt(i));
    return out;
  }

  function selectVersion(byteLen) {
    for (var v = 1; v <= 12; v++) {
      var spec = VER_M[v];
      var dataCap = spec[2] * spec[3] + spec[4] * spec[5];
      var headerBits = 4 + (v >= 10 ? 16 : 8);
      if (headerBits + byteLen * 8 <= dataCap * 8) return v;
    }
    return 12;
  }

  function encodeData(bytes, version) {
    var spec = VER_M[version];
    var dataCap = spec[2] * spec[3] + spec[4] * spec[5];
    var bits = [];
    function pushBits(val, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    }

    // Byte mode indicator (0100) + length
    pushBits(4, 4);
    var lenBits = version >= 10 ? 16 : 8;
    var maxBytes = Math.floor((dataCap * 8 - 4 - lenBits) / 8);
    var slice = bytes.slice(0, maxBytes);
    pushBits(slice.length, lenBits);
    for (var i = 0; i < slice.length; i++) pushBits(slice[i], 8);

    // Terminator + byte padding
    var totalBits = dataCap * 8;
    var term = Math.min(4, totalBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);

    var cw = [];
    for (var b = 0; b < bits.length; b += 8) {
      var val = 0;
      for (var k = 0; k < 8; k++) val = (val << 1) | bits[b + k];
      cw.push(val);
    }
    var pad = [0xec, 0x11];
    var p = 0;
    while (cw.length < dataCap) {
      cw.push(pad[p % 2]);
      p++;
    }

    // Split into blocks and interleave
    var ecPerBlock = spec[1];
    var blocks = [];
    var ecs = [];
    var offset = 0;
    for (var g1 = 0; g1 < spec[2]; g1++) {
      var blk1 = cw.slice(offset, offset + spec[3]);
      offset += spec[3];
      blocks.push(blk1);
      ecs.push(rsEncode(blk1, ecPerBlock));
    }
    for (var g2 = 0; g2 < spec[4]; g2++) {
      var blk2 = cw.slice(offset, offset + spec[5]);
      offset += spec[5];
      blocks.push(blk2);
      ecs.push(rsEncode(blk2, ecPerBlock));
    }

    var finalCw = [];
    var maxDataLen = Math.max(spec[3], spec[5]);
    for (var c = 0; c < maxDataLen; c++) {
      for (var bi = 0; bi < blocks.length; bi++) {
        if (c < blocks[bi].length) finalCw.push(blocks[bi][c]);
      }
    }
    for (var e = 0; e < ecPerBlock; e++) {
      for (var bj = 0; bj < ecs.length; bj++) {
        finalCw.push(ecs[bj][e]);
      }
    }

    var outBits = [];
    for (var fi = 0; fi < finalCw.length; fi++) {
      for (var bit = 7; bit >= 0; bit--) outBits.push((finalCw[fi] >> bit) & 1);
    }
    return outBits;
  }

  function createMatrix(version) {
    var size = version * 4 + 17;
    var mat = [];
    var res = [];
    for (var r = 0; r < size; r++) {
      mat.push(new Array(size).fill(0));
      res.push(new Array(size).fill(false));
    }

    function setMod(r, c, val) {
      if (r < 0 || r >= size || c < 0 || c >= size) return;
      mat[r][c] = val ? 1 : 0;
      res[r][c] = true;
    }

    function placeFinder(row, col) {
      for (var dr = -1; dr <= 7; dr++) {
        for (var dc = -1; dc <= 7; dc++) {
          var r = row + dr;
          var c = col + dc;
          if (r < 0 || r >= size || c < 0 || c >= size) continue;
          var isSep = dr === -1 || dr === 7 || dc === -1 || dc === 7;
          var isDark = !isSep && (
            dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
          );
          setMod(r, c, isDark);
        }
      }
    }

    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    // Alignment patterns
    var pos = ALIGN_POS[version];
    for (var i = 0; i < pos.length; i++) {
      for (var j = 0; j < pos.length; j++) {
        var ar = pos[i];
        var ac = pos[j];
        if (res[ar][ac]) continue;
        for (var dr = -2; dr <= 2; dr++) {
          for (var dc = -2; dc <= 2; dc++) {
            var dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setMod(ar + dr, ac + dc, dark);
          }
        }
      }
    }

    // Timing patterns
    for (var t = 8; t < size - 8; t++) {
      if (!res[6][t]) setMod(6, t, t % 2 === 0);
      if (!res[t][6]) setMod(t, 6, t % 2 === 0);
    }

    // Dark module & reserve format info
    setMod(size - 8, 8, true);
    for (var f = 0; f < 9; f++) {
      if (!res[8][f]) res[8][f] = true;
      if (!res[f][8]) res[f][8] = true;
    }
    for (var f2 = 0; f2 < 8; f2++) {
      res[8][size - 1 - f2] = true;
      if (f2 < 7) res[size - 1 - f2][8] = true;
    }

    // Version info for >= 7
    if (version >= 7) {
      var vInfo = version << 12;
      var rem = vInfo;
      var g = 0x1f25;
      for (var b = 17; b >= 12; b--) {
        if ((rem >> b) & 1) rem ^= (g << (b - 12));
      }
      var finalV = vInfo | rem;
      for (var k = 0; k < 18; k++) {
        var bit = ((finalV >> k) & 1) === 1;
        var vr = Math.floor(k / 3);
        var vc = size - 11 + (k % 3);
        setMod(vr, vc, bit);
        setMod(vc, vr, bit);
      }
    }

    return { size: size, mat: mat, res: res };
  }

  function placeData(grid, bits) {
    var size = grid.size;
    var bitIdx = 0;
    var upward = true;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (var i = 0; i < size; i++) {
        var row = upward ? size - 1 - i : i;
        for (var dc = 0; dc < 2; dc++) {
          var c = col - dc;
          if (!grid.res[row][c]) {
            grid.mat[row][c] = bitIdx < bits.length ? bits[bitIdx] : 0;
            bitIdx++;
          }
        }
      }
      upward = !upward;
    }
  }

  function maskFn(id, r, c) {
    switch (id) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
      case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
      case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
    }
    return false;
  }

  function applyFormat(mat, size, maskId) {
    // EC Level M = 00
    var data = (0 << 3) | maskId;
    var rem = data << 10;
    var g = 0x537;
    for (var b = 14; b >= 10; b--) {
      if ((rem >> b) & 1) rem ^= (g << (b - 10));
    }
    var fmt = ((data << 10) | rem) ^ 0x5412;

    for (var i = 0; i < 6; i++) {
      var bit = (fmt >> i) & 1;
      mat[8][i] = bit;
      mat[size - 1 - i][8] = bit;
    }
    mat[8][7] = (fmt >> 6) & 1;
    mat[8][8] = (fmt >> 7) & 1;
    mat[7][8] = (fmt >> 8) & 1;
    mat[size - 7][8] = (fmt >> 6) & 1;
    mat[8][size - 8] = (fmt >> 7) & 1;
    mat[8][size - 7] = (fmt >> 8) & 1;
    for (var j = 9; j < 15; j++) {
      var bit2 = (fmt >> j) & 1;
      mat[14 - j][8] = bit2;
      mat[8][size - 15 + j] = bit2;
    }
  }

  function penaltyScore(mat, size) {
    var score = 0;
    for (var r = 0; r < size; r++) {
      var runR = 1;
      var runC = 1;
      for (var c = 1; c < size; c++) {
        if (mat[r][c] === mat[r][c - 1]) runR++;
        else { if (runR >= 5) score += 3 + (runR - 5); runR = 1; }
        if (mat[c][r] === mat[c - 1][r]) runC++;
        else { if (runC >= 5) score += 3 + (runC - 5); runC = 1; }
      }
      if (runR >= 5) score += 3 + (runR - 5);
      if (runC >= 5) score += 3 + (runC - 5);
    }
    for (var r2 = 0; r2 < size - 1; r2++) {
      for (var c2 = 0; c2 < size - 1; c2++) {
        var v = mat[r2][c2];
        if (v === mat[r2][c2 + 1] && v === mat[r2 + 1][c2] && v === mat[r2 + 1][c2 + 1]) {
          score += 3;
        }
      }
    }
    return score;
  }

  function generate(text) {
    var bytes = toUtf8Bytes(String(text || ''));
    var version = selectVersion(bytes.length);
    var bits = encodeData(bytes, version);
    var grid = createMatrix(version);
    placeData(grid, bits);

    var bestMat = null;
    var bestScore = Infinity;
    for (var m = 0; m < 8; m++) {
      var clone = grid.mat.map(function (row) { return row.slice(); });
      for (var r = 0; r < grid.size; r++) {
        for (var c = 0; c < grid.size; c++) {
          if (!grid.res[r][c] && maskFn(m, r, c)) clone[r][c] ^= 1;
        }
      }
      applyFormat(clone, grid.size, m);
      var sc = penaltyScore(clone, grid.size);
      if (sc < bestScore) {
        bestScore = sc;
        bestMat = clone;
      }
    }

    return {
      version: version,
      size: grid.size,
      modules: bestMat.map(function (row) { return row.map(Boolean); })
    };
  }

  var api = { generate: generate };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    rootScope.PBQRCode = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
