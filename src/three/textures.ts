import * as THREE from 'three';
import type { ColumnDef } from './layout';

export const SANS = '"Inter", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
export const MONO = '"JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

let maxAniso = 4;
export function setMaxAnisotropy(v: number) {
  maxAniso = v;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.ceil(w));
  c.height = Math.max(2, Math.ceil(h));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponível');
  return [c, ctx];
}

function toTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

export function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

export interface SpriteOpts {
  fontSize?: number;
  color?: string;
  bg?: string;
  border?: string;
  height?: number;
  weight?: number;
  sub?: string;
  subColor?: string;
  mono?: boolean;
  depthTest?: boolean;
}

/** Cria um sprite de texto (sempre virado para a câmera). height = altura em unidades do mundo. */
export function makeTextSprite(text: string, o: SpriteOpts = {}): THREE.Sprite {
  const fs = o.fontSize ?? 64;
  const pad = fs * 0.42;
  const font = `${o.weight ?? 700} ${fs}px ${o.mono ? MONO : SANS}`;
  const subFs = Math.round(fs * 0.48);
  const subFont = `500 ${subFs}px ${SANS}`;
  const lines = text.split('\n');

  const [, m] = makeCanvas(4, 4);
  m.font = font;
  let maxW = Math.max(...lines.map((l) => m.measureText(l).width));
  if (o.sub) {
    m.font = subFont;
    maxW = Math.max(maxW, m.measureText(o.sub).width);
  }
  const h = lines.length * fs * 1.18 + (o.sub ? subFs * 1.45 : 0) + pad * 2;
  const [c, ctx] = makeCanvas(maxW + pad * 2.4, h);

  if (o.bg) {
    roundRect(ctx, 3, 3, c.width - 6, c.height - 6, fs * 0.38);
    ctx.fillStyle = o.bg;
    ctx.fill();
    if (o.border) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = o.border;
      ctx.stroke();
    }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font;
  ctx.fillStyle = o.color ?? '#e5e7eb';
  lines.forEach((l, i) => ctx.fillText(l, c.width / 2, pad + fs * 0.6 + i * fs * 1.18));
  if (o.sub) {
    ctx.font = subFont;
    ctx.fillStyle = o.subColor ?? '#94a3b8';
    ctx.fillText(o.sub, c.width / 2, pad + lines.length * fs * 1.18 + subFs * 0.55);
  }

  const mat = new THREE.SpriteMaterial({
    map: toTexture(c),
    transparent: true,
    depthWrite: false,
    depthTest: o.depthTest ?? true,
    toneMapped: false,
  });
  const s = new THREE.Sprite(mat);
  const worldH = o.height ?? 1;
  s.scale.set((worldH * c.width) / c.height, worldH, 1);
  return s;
}

export const PX_PER_UNIT = 128;

export interface RowTexOpts {
  width: number;
  height: number;
  header?: boolean;
  accent: string;
  cellHighlight?: { index: number; color: string };
}

/** Desenha uma linha de tabela (ou o cabeçalho) em uma textura */
export function rowTexture(cols: ColumnDef[], values: string[], o: RowTexOpts): THREE.CanvasTexture {
  const W = o.width * PX_PER_UNIT;
  const H = o.height * PX_PER_UNIT;
  const [c, ctx] = makeCanvas(W, H);
  roundRect(ctx, 2, 2, c.width - 4, c.height - 4, 12);
  ctx.fillStyle = o.header ? '#111c33' : 'rgba(10,18,36,0.93)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = o.header ? o.accent : 'rgba(148,163,184,0.25)';
  ctx.stroke();

  let x = 0;
  cols.forEach((col, i) => {
    const cw = col.w * c.width;
    if (o.cellHighlight && o.cellHighlight.index === i) {
      roundRect(ctx, x + 5, 6, cw - 10, c.height - 12, 10);
      ctx.fillStyle = o.cellHighlight.color;
      ctx.fill();
    }
    if (i > 0) {
      ctx.fillStyle = 'rgba(148,163,184,0.22)';
      ctx.fillRect(x, 10, 2, c.height - 20);
    }
    const pad = 14;
    let tx = x + pad;
    if (o.header) {
      if (col.pk || col.fk) {
        const tag = col.pk ? 'PK' : 'FK';
        ctx.font = `800 ${Math.round(c.height * 0.3)}px ${SANS}`;
        const tw = ctx.measureText(tag).width + 14;
        roundRect(ctx, tx, c.height * 0.27, tw, c.height * 0.46, 7);
        ctx.fillStyle = col.pk ? '#facc15' : '#a78bfa';
        ctx.fill();
        ctx.fillStyle = '#0b1220';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillText(tag, tx + 7, c.height / 2 + 1);
        tx += tw + 8;
      }
      ctx.font = `800 ${Math.round(c.height * 0.36)}px ${SANS}`;
      ctx.fillStyle = col.pk ? '#fde68a' : col.fk ? '#ddd6fe' : '#e2e8f0';
    } else {
      ctx.font = `600 ${Math.round(c.height * 0.4)}px ${MONO}`;
      ctx.fillStyle = col.pk ? '#fde047' : col.fk ? '#c4b5fd' : '#e2e8f0';
    }
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, values[i] ?? '', cw - (tx - x) - pad), tx, c.height / 2 + 1);
    x += cw;
  });
  return toTexture(c);
}

/** Painel de texto genérico (tela do usuário, painel de código da aplicação) */
export function panelTexture(
  lines: { text: string; color?: string; size?: number; mono?: boolean; weight?: number }[],
  w: number,
  h: number,
  opts: { bg?: string; border?: string } = {},
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(w, h);
  roundRect(ctx, 4, 4, w - 8, h - 8, 26);
  ctx.fillStyle = opts.bg ?? 'rgba(8,14,30,0.94)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = opts.border ?? '#334155';
  ctx.stroke();
  let y = 46;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  for (const l of lines) {
    const size = l.size ?? 34;
    ctx.font = `${l.weight ?? 600} ${size}px ${l.mono ? MONO : SANS}`;
    ctx.fillStyle = l.color ?? '#e2e8f0';
    ctx.fillText(fitText(ctx, l.text, w - 80), 40, y);
    y += size * 1.35;
  }
  return toTexture(c);
}

export function disposeObject(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    // Sprites compartilham uma geometria interna do three.js: não descartar
    if (mesh.geometry && !(o as THREE.Sprite).isSprite) mesh.geometry.dispose();
    const mat = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
    if (mat) {
      const mats = Array.isArray(mat) ? mat : [mat];
      for (const m of mats) {
        const mm = m as THREE.Material & { map?: THREE.Texture | null };
        if (mm.map) mm.map.dispose();
        m.dispose();
      }
    }
  });
}
