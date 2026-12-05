(function (global) {
  "use strict";

  // ISO/IEC 18004 Byte-mode QR Code Generator (EC Level M, Versions 1..10, 100% offline)
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGalois() {
    let x = 1;
    for (let i = 0; i < 255; i += 1) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i += 1) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i += 1) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j += 1) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const rem = new Array(ecCount).fill(0);
    for (let i = 0; i < data.length; i += 1) {
      const factor = data[i] ^ rem.shift();
      rem.push(0);
      if (factor !== 0) {
        for (let j = 0; j < ecCount; j += 1) {
          rem[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return rem;
  }

  // EC Level M table (Versions 1..10): [dataCodewords, ecPerBlock, [[count, dataPerBlock], ...]]
  const VERSION_SPECS_M = {
    1: { dataCw: 16, ecPerBlock: 10, blocks: [[1, 16]], align: [] },
    2: { dataCw: 28, ecPerBlock: 16, blocks: [[1, 28]], align: [6, 18] },
    3: { dataCw: 44, ecPerBlock: 26, blocks: [[1, 44]], align: [6, 22] },
    4: { dataCw: 64, ecPerBlock: 18, blocks: [[2, 32]], align: [6, 26] },
    5: { dataCw: 86, ecPerBlock: 24, blocks: [[2, 43]], align: [6, 30] },
    6: { dataCw: 108, ecPerBlock: 16, blocks: [[4, 27]], align: [6, 34] },
    7: { dataCw: 124, ecPerBlock: 18, blocks: [[4, 31]], align: [6, 22, 38] },
    8: { dataCw: 154, ecPerBlock: 22, blocks: [[2, 38], [2, 39]], align: [6, 24, 42] },
    9: { dataCw: 182, ecPerBlock: 22, blocks: [[3, 36], [2, 37]], align: [6, 26, 46] },
    10: { dataCw: 216, ecPerBlock: 26, blocks: [[4, 43], [1, 44]], align: [6, 28, 50] }
  };

  function encodeUtf8Bytes(text) {
    if (typeof TextEncoder === "function") {
      return Array.from(new TextEncoder().encode(String(text || "")));
    }
    const encoded = unescape(encodeURIComponent(String(text || "")));
    const out = [];
    for (let i = 0; i < encoded.length; i += 1) {
      out.push(encoded.charCodeAt(i));
    }
    return out;
  }

  function pickVersion(byteLen) {
    for (let v = 1; v <= 10; v += 1) {
      const countBits = v <= 9 ? 8 : 16;
      const capBytes = Math.floor((VERSION_SPECS_M[v].dataCw * 8 - 4 - countBits) / 8);
      if (byteLen <= capBytes) return v;
    }
    return 10;
  }

  function buildCodewords(bytes, version) {
    const spec = VERSION_SPECS_M[version];
    const countBits = version <= 9 ? 8 : 16;
    const maxBytes = Math.floor((spec.dataCw * 8 - 4 - countBits) / 8);
    const payload = bytes.slice(0, maxBytes);

    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i -= 1) {
        bits.push((val >>> i) & 1);
      }
    }

    // Mode 0100 (Byte)
    pushBits(0b0100, 4);
    pushBits(payload.length, countBits);
    for (let i = 0; i < payload.length; i += 1) {
      pushBits(payload[i], 8);
    }

    const totalBits = spec.dataCw * 8;
    const termLen = Math.min(4, totalBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j += 1) {
        b = (b << 1) | bits[i + j];
      }
      dataCw.push(b);
    }

    let padToggle = 0;
    while (dataCw.length < spec.dataCw) {
      dataCw.push(padToggle === 0 ? 0xec : 0x11);
      padToggle ^= 1;
    }

    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let g = 0; g < spec.blocks.length; g += 1) {
      const [blockCount, blockDataLen] = spec.blocks[g];
      for (let b = 0; b < blockCount; b += 1) {
        const slice = dataCw.slice(offset, offset + blockDataLen);
        offset += blockDataLen;
        dataBlocks.push(slice);
        ecBlocks.push(rsComputeRemainder(slice, spec.ecPerBlock));
      }
    }

    const interleaved = [];
    const maxDataLen = Math.max.apply(
      null,
      dataBlocks.map((blk) => blk.length)
    );
    for (let i = 0; i < maxDataLen; i += 1) {
      for (let b = 0; b < dataBlocks.length; b += 1) {
        if (i < dataBlocks[b].length) interleaved.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < spec.ecPerBlock; i += 1) {
      for (let b = 0; b < ecBlocks.length; b += 1) {
        interleaved.push(ecBlocks[b][i]);
      }
    }
    return interleaved;
  }

  function computeFormatBitsM(mask) {
    // EC Level M = 00
    const data = mask & 0x07;
    let rem = data << 10;
    for (let i = 14; i >= 10; i -= 1) {
      if ((rem >>> i) & 1) {
        rem ^= 0x537 << (i - 10);
      }
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function computeVersionBits(version) {
    let rem = version << 12;
    for (let i = 17; i >= 12; i -= 1) {
      if ((rem >>> i) & 1) {
        rem ^= 0x1f25 << (i - 12);
      }
    }
    return (version << 12) | rem;
  }

  function buildBaseMatrix(version) {
    const size = version * 4 + 17;
    const mat = Array.from({ length: size }, () => new Int8Array(size));
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    function setFunc(r, c, dark) {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mat[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    }

    function drawFinder(top, left) {
      for (let dr = -1; dr <= 7; dr += 1) {
        for (let dc = -1; dc <= 7; dc += 1) {
          const r = top + dr;
          const c = left + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const dark =
            dr >= 0 &&
            dr <= 6 &&
            dc >= 0 &&
            dc <= 6 &&
            (dr === 0 ||
              dr === 6 ||
              dc === 0 ||
              dc === 6 ||
              (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFunc(r, c, dark);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i += 1) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    // Alignment patterns
    const coords = VERSION_SPECS_M[version].align;
    for (let i = 0; i < coords.length; i += 1) {
      for (let j = 0; j < coords.length; j += 1) {
        const cr = coords[i];
        const cc = coords[j];
        const overlapsFinder =
          (cr <= 8 && cc <= 8) ||
          (cr <= 8 && cc >= size - 9) ||
          (cr >= size - 9 && cc <= 8);
        if (overlapsFinder) continue;
        for (let dr = -2; dr <= 2; dr += 1) {
          for (let dc = -2; dc <= 2; dc += 1) {
            const dist = Math.max(Math.abs(dr), Math.abs(dc));
            setFunc(cr + dr, cc + dc, dist === 0 || dist === 2);
          }
        }
      }
    }

    // Reserve format info areas & dark module
    for (let i = 0; i <= 8; i += 1) {
      if (i !== 6) {
        setFunc(8, i, false);
        setFunc(i, 8, false);
      }
    }
    for (let i = size - 8; i < size; i += 1) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
    setFunc(size - 8, 8, true);

    // Version info areas (versions >= 7)
    if (version >= 7) {
      const vBits = computeVersionBits(version);
      for (let i = 0; i < 18; i += 1) {
        const dark = ((vBits >>> i) & 1) === 1;
        const r = Math.floor(i / 3);
        const c = size - 11 + (i % 3);
        setFunc(r, c, dark);
        setFunc(c, r, dark);
      }
    }

    return { size, mat, isFunc };
  }

  function placeDataBits(size, mat, isFunc, codewords) {
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;

    for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
      if (rightCol === 6) rightCol -= 1;
      for (let step = 0; step < size; step += 1) {
        const r = upward ? size - 1 - step : step;
        for (let k = 0; k < 2; k += 1) {
          const c = rightCol - k;
          if (isFunc[r][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
            bitIdx += 1;
          }
          mat[r][c] = bit;
        }
      }
      upward = !upward;
    }
  }

  function maskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function writeFormatBits(size, mat, mask) {
    const bits = computeFormatBitsM(mask);
    // Bit 0 is LSB, written in standard ISO positions
    for (let i = 0; i <= 5; i += 1) {
      mat[8][i] = (bits >>> (14 - i)) & 1;
    }
    mat[8][7] = (bits >>> 8) & 1;
    mat[8][8] = (bits >>> 7) & 1;
    mat[7][8] = (bits >>> 6) & 1;
    for (let i = 9; i < 15; i += 1) {
      mat[14 - i][8] = (bits >>> (14 - i)) & 1;
    }

    for (let i = 0; i < 8; i += 1) {
      mat[8][size - 1 - i] = (bits >>> i) & 1;
    }
    for (let i = 0; i < 7; i += 1) {
      mat[size - 1 - i][8] = (bits >>> (14 - i)) & 1;
    }
  }

  function penaltyScore(size, mat) {
    let score = 0;
    // Rule 1: runs of 5+
    for (let r = 0; r < size; r += 1) {
      let run = 1;
      for (let c = 1; c < size; c += 1) {
        if (mat[r][c] === mat[r][c - 1]) {
          run += 1;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          run = 1;
        }
      }
    }
    for (let c = 0; c < size; c += 1) {
      let run = 1;
      for (let r = 1; r < size; r += 1) {
        if (mat[r][c] === mat[r - 1][c]) {
          run += 1;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          run = 1;
        }
      }
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r += 1) {
      for (let c = 0; c < size - 1; c += 1) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) {
          score += 3;
        }
      }
    }
    // Rule 4: balance
    let dark = 0;
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (mat[r][c]) dark += 1;
      }
    }
    const pct = (dark * 100) / (size * size);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function generateMatrix(text) {
    const bytes = encodeUtf8Bytes(text);
    const version = pickVersion(bytes.length);
    const codewords = buildCodewords(bytes, version);
    const base = buildBaseMatrix(version);
    placeDataBits(base.size, base.mat, base.isFunc, codewords);

    let bestMat = null;
    let bestPenalty = Infinity;

    for (let mask = 0; mask < 8; mask += 1) {
      const candidate = base.mat.map((row) => Int8Array.from(row));
      for (let r = 0; r < base.size; r += 1) {
        for (let c = 0; c < base.size; c += 1) {
          if (!base.isFunc[r][c] && maskBit(mask, r, c)) {
            candidate[r][c] ^= 1;
          }
        }
      }
      writeFormatBits(base.size, candidate, mask);
      const pen = penaltyScore(base.size, candidate);
      if (pen < bestPenalty) {
        bestPenalty = pen;
        bestMat = candidate;
      }
    }

    return { size: base.size, version: version, matrix: bestMat };
  }

  function renderSvgElement(doc, text, pixelSize) {
    const qr = generateMatrix(text);
    const quiet = 4;
    const totalMods = qr.size + quiet * 2;
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = doc.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 " + totalMods + " " + totalMods);
    svg.setAttribute("width", String(pixelSize || 220));
    svg.setAttribute("height", String(pixelSize || 220));
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Código QR del menú");
    svg.setAttribute("shape-rendering", "crispEdges");

    const bg = doc.createElementNS(svgNS, "rect");
    bg.setAttribute("width", String(totalMods));
    bg.setAttribute("height", String(totalMods));
    bg.setAttribute("fill", "#FFFFFF");
    svg.appendChild(bg);

    const pathParts = [];
    for (let r = 0; r < qr.size; r += 1) {
      for (let c = 0; c < qr.size; c += 1) {
        if (qr.matrix[r][c]) {
          pathParts.push("M" + (c + quiet) + "," + (r + quiet) + "h1v1h-1z");
        }
      }
    }

    const path = doc.createElementNS(svgNS, "path");
    path.setAttribute("d", pathParts.join(""));
    path.setAttribute("fill", "#1C1917");
    svg.appendChild(path);

    return svg;
  }

  global.MesaListaQR = {
    generateMatrix,
    renderSvgElement
  };
})(globalThis);
