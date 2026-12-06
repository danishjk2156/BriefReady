import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three';

/**
 * Tileable fine brushed-metal micro-grain texture for satin brass & oxidised copper trim.
 */
export function createBrushedMetalTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#848484';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 1) {
      const base = 116 + (Math.sin(y * 1.9) * 0.5 + 0.5) * 28;
      ctx.fillStyle = `rgb(${base | 0},${base | 0},${base | 0})`;
      ctx.fillRect(0, y, size, 1);
    }
    for (let i = 0; i < 480; i += 1) {
      const y = (i * 37) % size;
      const x = (i * 73) % size;
      const w = 18 + (i % 56);
      const shade = i % 2 === 0 ? 150 : 98;
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.22)`;
      ctx.fillRect(x, y, w, 1);
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Deep Verdigris architectural veined marble texture (Forest Ink #15221F + Deep Verdigris #1B6B58 + subtle Sage Patina #83B49B veins).
 */
export function createVerdigrisMarbleTexture(): CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#14231F');
    grad.addColorStop(0.5, '#19352D');
    grad.addColorStop(1, '#12201D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle organic stone mineral clouds
    for (let i = 0; i < 95; i += 1) {
      const x = (i * 157) % size;
      const y = (i * 239) % size;
      const r = 36 + (i % 70);
      const rg = ctx.createRadialGradient(x, y, 4, x, y, r);
      rg.addColorStop(0, i % 3 === 0 ? 'rgba(27, 107, 88, 0.14)' : 'rgba(131, 180, 155, 0.06)');
      rg.addColorStop(1, 'rgba(21, 34, 31, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Fine mineral marble veins (sage patina + muted brass dust)
    for (let v = 0; v < 18; v += 1) {
      ctx.beginPath();
      let x = ((v * 83) % size) - 40;
      let y = (v * 31) % size;
      ctx.moveTo(x, y);
      for (let s = 0; s < 9; s += 1) {
        x += 44 + ((v * 13 + s * 29) % 36);
        y += Math.sin(s * 0.9 + v) * 28;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle =
        v % 5 === 0 ? 'rgba(210, 173, 112, 0.14)' : 'rgba(131, 180, 155, 0.11)';
      ctx.lineWidth = v % 4 === 0 ? 1.6 : 0.85;
      ctx.stroke();
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Warm Paper travertine stone texture (#F3EFE5 / #E6DFCF) for terraced architectural platforms.
 */
export function createWarmTravertineTexture(): CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#EFE9DC';
    ctx.fillRect(0, 0, size, size);

    // Subtle sedimentary stone horizontal grain
    for (let y = 0; y < size; y += 3) {
      const alpha = 0.025 + ((Math.sin(y * 0.23) * 0.5 + 0.5) * 0.04);
      ctx.fillStyle = `rgba(145, 134, 114, ${alpha.toFixed(3)})`;
      ctx.fillRect(0, y, size, 2);
    }
    for (let i = 0; i < 1800; i += 1) {
      const x = (i * 193) % size;
      const y = (i * 307) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,246,0.3)' : 'rgba(180,170,152,0.12)';
      ctx.fillRect(x, y, 3, 1);
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(1.5, 1.5);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Low-contrast Forest Ink architectural floor surface with ultra-restrained engraved brass lines.
 */
export function createArchitecturalFloorTexture(): CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#13201D';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 2400; i += 1) {
      const x = (i * 197) % size;
      const y = (i * 313) % size;
      const v = 20 + (i % 10);
      ctx.fillStyle = `rgba(${v},${v + 12},${v + 9},0.22)`;
      ctx.fillRect(x, y, 2, 2);
    }

    // Ultra-subtle architectural tile joints (restrained contrast)
    ctx.strokeStyle = 'rgba(210, 173, 112, 0.055)';
    ctx.lineWidth = 1;
    for (let p = 0; p <= size; p += 128) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
