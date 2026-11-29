import * as THREE from "three";

/** Procedural textures, drawn on canvas at runtime so nothing has to be downloaded. Client-only. */

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return { c, g: c.getContext("2d")! };
}

/** Solar array: dark cells with a sheen, silver busbars and a white frame. */
export function solarCellTexture(cols = 3, rows = 5, W = 384, H = 640) {
  const { c, g } = canvas(W, H);
  g.fillStyle = "#c9ccd1"; g.fillRect(0, 0, W, H);
  const pad = 10, cw = (W - pad * 2) / cols, ch = (H - pad * 2) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = pad + i * cw + 3, y = pad + j * ch + 3, w = cw - 6, h = ch - 6;
    const grad = g.createLinearGradient(x, y, x + w, y + h);
    grad.addColorStop(0, "#0d1b4d"); grad.addColorStop(0.55, "#16307a"); grad.addColorStop(1, "#0a143a");
    g.fillStyle = grad; g.fillRect(x, y, w, h);
    // chamfered corners like real monocrystalline cells
    g.fillStyle = "#c9ccd1";
    const k = 9;
    [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(([cx, cy, sx, sy]) => {
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + k * sx, cy); g.lineTo(cx, cy + k * sy); g.closePath(); g.fill();
    });
    g.strokeStyle = "rgba(200, 210, 230, .55)"; g.lineWidth = 1;
    for (let b = 1; b <= 3; b++) { const yy = y + (h * b) / 4; g.beginPath(); g.moveTo(x + 2, yy); g.lineTo(x + w - 2, yy); g.stroke(); }
    g.strokeStyle = "rgba(160, 180, 220, .12)";
    for (let f = 0; f < w; f += 4) { g.beginPath(); g.moveTo(x + f, y); g.lineTo(x + f, y + h); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** Crinkled multi-layer insulation: a height field of random creases turned into a normal map. */
export function foilNormalTexture(size = 512) {
  const { c, g } = canvas(size, size);
  g.fillStyle = "rgb(128,128,128)"; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 520; i++) {
    const x = Math.random() * size, y = Math.random() * size, a = Math.random() * Math.PI, l = 20 + Math.random() * 120;
    const v = Math.random() < 0.5 ? 0 : 255;
    g.strokeStyle = `rgba(${v},${v},${v},${0.05 + Math.random() * 0.12})`;
    g.lineWidth = 1 + Math.random() * 7;
    g.beginPath(); g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l + (Math.random() - 0.5) * 20, y + Math.sin(a) * l + (Math.random() - 0.5) * 20);
    g.stroke();
  }
  const src = g.getImageData(0, 0, size, size).data, out = g.createImageData(size, size), o = out.data;
  const hgt = (x: number, y: number) => src[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (hgt(x + 1, y) - hgt(x - 1, y)) * 3, dy = (hgt(x, y + 1) - hgt(x, y - 1)) * 3;
    const n = new THREE.Vector3(-dx, -dy, 1).normalize(), i = (y * size + x) * 4;
    o[i] = (n.x * 0.5 + 0.5) * 255; o[i + 1] = (n.y * 0.5 + 0.5) * 255; o[i + 2] = (n.z * 0.5 + 0.5) * 255; o[i + 3] = 255;
  }
  g.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  return t;
}

/** Engine bell: polished metal near the throat cooling to blued and straw heat tint at the lip. */
export function heatTintTexture() {
  const { c, g } = canvas(4, 256);
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#7d5a3c"); grad.addColorStop(0.25, "#b48a52"); grad.addColorStop(0.5, "#5e4f74");
  grad.addColorStop(0.75, "#3c5a8a"); grad.addColorStop(1, "#9aa3ad");
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Radiator panel: white with fine horizontal louvres. */
export function radiatorTexture() {
  const { c, g } = canvas(256, 256);
  g.fillStyle = "#e6e6e2"; g.fillRect(0, 0, 256, 256);
  for (let y = 8; y < 256; y += 14) { g.fillStyle = "#b9bcbf"; g.fillRect(10, y, 236, 3); g.fillStyle = "#ffffff"; g.fillRect(10, y + 3, 236, 1); }
  g.strokeStyle = "#9da1a5"; g.lineWidth = 3; g.strokeRect(4, 4, 248, 248);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
