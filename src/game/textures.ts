import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

/** Arena floor texture with style variants */
export function fieldTexture(a: string, b: string, repeatX: number, repeatY: number, style: 'stripes' | 'grid' | 'moon' | 'magma' | 'coliseum' = 'stripes'): THREE.Texture {
  const key = `field-${style}-${a}-${b}`;
  let base = cache.get(key);
  if (!base) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const g = c.getContext('2d')!;
    if (style === 'grid') {
      g.fillStyle = a; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = b; g.globalAlpha = 0.55; g.lineWidth = 4;
      g.strokeRect(2, 2, 252, 252);
      g.globalAlpha = 0.22; g.lineWidth = 2;
      for (let i = 64; i < 256; i += 64) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
      }
      g.globalAlpha = 1;
    } else if (style === 'moon') {
      g.fillStyle = a; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 18; i++) {
        const x = (i * 73) % 256, y = (i * 137) % 256, r = 8 + (i % 5) * 6;
        g.fillStyle = b; g.globalAlpha = 0.35;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 2; g.stroke();
      }
      g.globalAlpha = 1;
    } else if (style === 'magma') {
      g.fillStyle = a; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = b; g.lineWidth = 6; g.globalAlpha = 0.7;
      g.beginPath();
      g.moveTo(0, 48); g.lineTo(74, 96); g.lineTo(154, 62); g.lineTo(256, 48);
      g.moveTo(90, 0); g.lineTo(126, 128); g.lineTo(80, 256);
      g.moveTo(154, 62); g.lineTo(212, 184); g.lineTo(256, 200);
      g.stroke();
      g.strokeStyle = '#fde047'; g.lineWidth = 2; g.globalAlpha = 0.8; g.stroke();
      g.globalAlpha = 1;
    } else if (style === 'coliseum') {
      g.fillStyle = a; g.fillRect(0, 0, 256, 256);
      // royal stone tiles with gold inlay
      g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 3;
      g.strokeRect(2, 2, 124, 124); g.strokeRect(130, 130, 124, 124);
      g.strokeStyle = b; g.globalAlpha = 0.45; g.lineWidth = 4;
      g.strokeRect(4, 4, 248, 248);
      g.beginPath(); g.moveTo(128, 0); g.lineTo(128, 256); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
      g.fillStyle = b; g.globalAlpha = 0.25;
      g.beginPath(); g.moveTo(128, 96); g.lineTo(160, 128); g.lineTo(128, 160); g.lineTo(96, 128); g.closePath(); g.fill();
      g.globalAlpha = 1;
    } else {
      g.fillStyle = a; g.fillRect(0, 0, 256, 128);
      g.fillStyle = b; g.fillRect(0, 128, 256, 128);
    }
    const img = g.getImageData(0, 0, 256, 256);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 14;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
    base = new THREE.CanvasTexture(c);
    base.colorSpace = THREE.SRGBColorSpace;
    base.wrapS = base.wrapT = THREE.RepeatWrapping;
    base.anisotropy = 8;
    cache.set(key, base);
  }
  const t = base.clone();
  t.needsUpdate = true;
  t.repeat.set(repeatX, repeatY);
  return t;
}

export function badgeTexture(text: string, color: string, border: string): THREE.Texture {
  const key = `badge-${text}-${color}-${border}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 384; c.height = 96;
  const g = c.getContext('2d')!;
  g.font = '900 32px "Inter", "Segoe UI", Arial, sans-serif';
  const w = Math.min(368, g.measureText(text).width + 44);
  const x = 192 - w / 2;
  g.fillStyle = 'rgba(10, 12, 22, 0.85)';
  g.strokeStyle = border;
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(x, 16, w, 64, 32);
  g.fill();
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, 192, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

/** Diagonal hazard-stripe end zone */
export function zoneTexture(color: string, w: number, d: number): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = color; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 28;
  for (let i = -256; i < 512; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(w / 8, d / 8);
  return t;
}

export function nameTexture(name: string, color: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '600 26px "Inter", "Segoe UI", Arial, sans-serif';
  const w = Math.min(240, g.measureText(name).width + 28);
  g.fillStyle = 'rgba(10,12,20,0.55)';
  const x = 128 - w / 2;
  g.beginPath();
  g.roundRect(x, 14, w, 36, 18);
  g.fill();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(name, 128, 33);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function textTexture(text: string, color: string, bg = 'rgba(0,0,0,0)'): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.font = '900 64px "Inter", "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function basketballTexture(): THREE.Texture {
  const key = 'basketball';
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#f08a3c'); grad.addColorStop(1, '#d9661c');
  g.fillStyle = grad; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#2a1608'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, 64); g.lineTo(256, 64); g.stroke();
  for (const x of [0, 64, 128, 192, 256]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); }
  g.beginPath(); g.arc(32, 64, 48, -Math.PI / 2.2, Math.PI / 2.2); g.stroke();
  g.beginPath(); g.arc(160, 64, 48, Math.PI - Math.PI / 2.2, Math.PI + Math.PI / 2.2); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, tex);
  return tex;
}

export function chevronTexture(fg: string, bg: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = fg; g.lineWidth = 13; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(30, 24); g.lineTo(74, 64); g.lineTo(30, 104); g.stroke();
  g.globalAlpha = 0.45;
  g.beginPath(); g.moveTo(62, 24); g.lineTo(106, 64); g.lineTo(62, 104); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}
