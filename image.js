// Photo cleanup, all on the device: AI background removal, white studio backdrop,
// centering, soft shadow, lighting fix, and (garments) softened wrinkle shading.

const BG_LIBS = [
  "https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm",
  "https://esm.sh/@imgly/background-removal@1.7.0",
];
let bgLib = null;
async function loadBg() {
  if (bgLib) return bgLib;
  let err;
  for (const url of BG_LIBS) {
    try { bgLib = await import(url); return bgLib; } catch (e) { err = e; }
  }
  throw err;
}

const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

async function fileToCanvas(file, max = 1400) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => createImageBitmap(file));
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = canvas(Math.round(bmp.width * s), Math.round(bmp.height * s));
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}
const canvasToBlob = (c, type = "image/png", q) => new Promise((r) => c.toBlob(r, type, q));
async function blobToCanvas(blob) {
  const bmp = await createImageBitmap(blob);
  const c = canvas(bmp.width, bmp.height);
  c.getContext("2d").drawImage(bmp, 0, 0);
  return c;
}

function trim(c) {
  const ctx = c.getContext("2d");
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return c;
  const out = canvas(x1 - x0 + 1, y1 - y0 + 1);
  out.getContext("2d").drawImage(c, -x0, -y0);
  return out;
}

// Even out lighting. `flatten` (0..1) removes large-scale shading such as wrinkle shadows
// while keeping fabric texture; levels then brighten and lift contrast slightly.
function relight(c, flatten) {
  const w = c.width, h = c.height, ctx = c.getContext("2d");
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  let low = null;
  if (flatten > 0) {
    // blur by down- and up-scaling; un-premultiplied read = masked blur
    const k = Math.max(8, Math.round(Math.max(w, h) / 40));
    const small = canvas(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k)));
    const sctx = small.getContext("2d"); sctx.imageSmoothingQuality = "high";
    sctx.drawImage(c, 0, 0, small.width, small.height);
    const big = canvas(w, h), bctx = big.getContext("2d"); bctx.imageSmoothingQuality = "high";
    bctx.drawImage(small, 0, 0, w, h);
    low = bctx.getImageData(0, 0, w, h).data;
  }
  // mean luminance of the garment
  let sum = 0, n = 0;
  const lum = (i, a) => 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
  for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 200) { sum += lum(i, d); n++; }
  const mean = n ? sum / n : 128;
  // percentile levels
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) hist[Math.round(lum(i, d))]++;
  let acc = 0, lo = 0, hi = 255; const total = hist.reduce((a, b) => a + b, 0) || 1;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc < total * 0.01) lo = v; if (acc < total * 0.995) hi = v; }
  hi = Math.max(hi, lo + 40);
  const gain = Math.min(1.35, 245 / hi);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    let f = gain;
    if (low) {
      const L = Math.max(8, lum(i, low));
      f *= (mean + (L - mean) * (1 - flatten)) / L;
    }
    for (let j = 0; j < 3; j++) {
      let v = d[i + j] * f;
      v = (v - 128) * 1.05 + 128 + 4; // a touch of contrast and lift
      d[i + j] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * @param {File} file
 * @param {{kind:'garment'|'outfit', removeBg?:boolean, fixLight?:boolean, onStatus?:(s:string)=>void}} opts
 * @returns {Promise<{image:string, thumb:string, bgRemoved:boolean}>} JPEG data URLs
 */
export async function processPhoto(file, { kind = "garment", removeBg = true, fixLight = true, onStatus = () => {} } = {}) {
  onStatus("Reading photo…");
  let src = await fileToCanvas(file);
  let cut = null, bgRemoved = false;
  if (removeBg) {
    try {
      onStatus("Loading AI cutout (first time takes a moment)…");
      const lib = await loadBg();
      const fn = lib.removeBackground || lib.default;
      const blob = await fn(await canvasToBlob(src), {
        output: { format: "image/png" },
        progress: (key, cur, tot) => { if (key.startsWith("fetch") && tot) onStatus(`Downloading AI model… ${Math.round((cur / tot) * 100)}%`); else onStatus("Removing background…"); },
      });
      cut = trim(await blobToCanvas(blob));
      bgRemoved = true;
    } catch (e) {
      console.warn("Background removal failed", e);
      onStatus("Couldn't remove background — keeping original.");
    }
  }
  if (!cut) cut = src;
  onStatus("Styling…");
  if (fixLight) relight(cut, kind === "garment" && bgRemoved ? 0.7 : 0);

  const W = 1000, H = kind === "outfit" ? 1250 : 1000;
  const out = canvas(W, H), ctx = out.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
  const pad = bgRemoved ? 0.09 : 0;
  const s = bgRemoved ? Math.min((W * (1 - 2 * pad)) / cut.width, (H * (1 - 2 * pad)) / cut.height)
                      : Math.max(W / cut.width, H / cut.height); // no cutout: fill the frame
  const dw = cut.width * s, dh = cut.height * s, dx = (W - dw) / 2, dy = (H - dh) / 2;
  if (bgRemoved && "filter" in ctx) {
    const sil = canvas(cut.width, cut.height), sctx = sil.getContext("2d");
    sctx.drawImage(cut, 0, 0); sctx.globalCompositeOperation = "source-in"; sctx.fillStyle = "#000"; sctx.fillRect(0, 0, sil.width, sil.height);
    ctx.save(); ctx.filter = "blur(18px)"; ctx.globalAlpha = kind === "outfit" ? 0.10 : 0.16;
    ctx.drawImage(sil, dx + 4, dy + 14, dw, dh); ctx.restore();
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(cut, dx, dy, dw, dh);

  const image = out.toDataURL("image/jpeg", 0.84);
  const t = canvas(360, Math.round(360 * H / W));
  const tctx = t.getContext("2d"); tctx.imageSmoothingQuality = "high"; tctx.drawImage(out, 0, 0, t.width, t.height);
  const thumb = t.toDataURL("image/jpeg", 0.8);
  onStatus("");
  return { image, thumb, bgRemoved };
}

export function preloadAI() { loadBg().catch(() => {}); }
