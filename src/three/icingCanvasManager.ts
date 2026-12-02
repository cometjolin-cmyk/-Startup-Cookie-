import * as THREE from 'three';
import type {
  CreamStroke,
  CreamStyle,
  IcingBrushSize,
  IcingStroke,
  SprinkleItem,
  SugarCharmId,
  SugarCharmItem,
} from '../types/cookie';

export const ICING_CANVAS_SIZE = 1024;

export function getBrushDiameterPx(size: IcingBrushSize): number {
  return size === 'fine' ? 18 : 42;
}

const SPRINKLE_COLORS = ['#D63638', '#2E7D32', '#FFFFFF', '#F4B400'] as const;

type DecorationAction =
  | { type: 'stroke'; stroke: IcingStroke }
  | { type: 'cream'; stroke: CreamStroke }
  | { type: 'sprinkles'; items: SprinkleItem[] }
  | { type: 'charms'; items: SugarCharmItem[] };

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function adjustHexColor(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  if (amount >= 0) {
    // Blend toward pure warm highlight white
    const nr = Math.round(r + (255 - r) * amount);
    const ng = Math.round(g + (255 - g) * amount);
    const nb = Math.round(b + (255 - b) * amount);
    return `rgb(${nr}, ${ng}, ${nb})`;
  }
  // Blend toward warm bakery cocoa (#5A331C) so white cream shades warmly
  const t = Math.min(1, -amount);
  const nr = Math.round(r + (90 - r) * t);
  const ng = Math.round(g + (51 - g) * t);
  const nb = Math.round(b + (28 - b) * t);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

function createDoughBaseCanvases(): {
  speckleCanvas: HTMLCanvasElement;
  bumpBaseCanvas: HTMLCanvasElement;
} {
  const size = 512;
  const rng = mulberry32(20261225);

  const speckleCanvas = document.createElement('canvas');
  speckleCanvas.width = size;
  speckleCanvas.height = size;
  const sCtx = speckleCanvas.getContext('2d')!;

  for (let i = 0; i < 3200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.6 + rng() * 1.8;
    const isDark = rng() > 0.6;
    sCtx.fillStyle = isDark
      ? `rgba(110, 62, 34, ${0.07 + rng() * 0.11})`
      : `rgba(255, 248, 236, ${0.1 + rng() * 0.16})`;
    sCtx.beginPath();
    sCtx.arc(x, y, r, 0, Math.PI * 2);
    sCtx.fill();
  }

  for (let i = 0; i < 120; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 10 + rng() * 26;
    const grad = sCtx.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, 'rgba(255, 245, 228, 0.1)');
    grad.addColorStop(1, 'rgba(255, 245, 228, 0)');
    sCtx.fillStyle = grad;
    sCtx.beginPath();
    sCtx.arc(x, y, rad, 0, Math.PI * 2);
    sCtx.fill();
  }

  const bumpBaseCanvas = document.createElement('canvas');
  bumpBaseCanvas.width = size;
  bumpBaseCanvas.height = size;
  const bCtx = bumpBaseCanvas.getContext('2d')!;

  bCtx.fillStyle = 'rgb(56, 56, 56)';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 4000; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.7 + rng() * 2.1;
    const bright = rng() > 0.48;
    bCtx.fillStyle = bright
      ? `rgba(104, 104, 104, ${0.12 + rng() * 0.16})`
      : `rgba(28, 28, 28, ${0.12 + rng() * 0.16})`;
    bCtx.beginPath();
    bCtx.arc(x, y, r, 0, Math.PI * 2);
    bCtx.fill();
  }

  return { speckleCanvas, bumpBaseCanvas };
}

function traceSmoothStrokePath(
  ctx: CanvasRenderingContext2D,
  points: Array<{ x: number; y: number }>,
  closed = false,
): void {
  if (points.length === 0) return;
  ctx.beginPath();

  if (closed && points.length >= 3) {
    const firstMidX = (points[points.length - 1].x + points[0].x) * 0.5;
    const firstMidY = (points[points.length - 1].y + points[0].y) * 0.5;
    ctx.moveTo(firstMidX, firstMidY);
    for (let i = 0; i < points.length; i++) {
      const curr = points[i];
      const next = points[(i + 1) % points.length];
      const midX = (curr.x + next.x) * 0.5;
      const midY = (curr.y + next.y) * 0.5;
      ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
    }
    ctx.closePath();
    return;
  }

  ctx.moveTo(points[0].x, points[0].y);

  if (points.length === 1) {
    ctx.lineTo(points[0].x + 0.01, points[0].y + 0.01);
    return;
  }

  if (points.length === 2) {
    ctx.lineTo(points[1].x, points[1].y);
    return;
  }

  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) * 0.5;
    const midY = (points[i].y + points[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

function drawStrokeOnColorCanvas(
  ctx: CanvasRenderingContext2D,
  stroke: IcingStroke,
): void {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  traceSmoothStrokePath(ctx, stroke.points);
  ctx.strokeStyle = 'rgba(74, 42, 22, 0.14)';
  ctx.lineWidth = stroke.radiusPx * 1.1;
  ctx.stroke();

  traceSmoothStrokePath(ctx, stroke.points);
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.radiusPx;
  ctx.stroke();

  ctx.restore();
}

function drawStrokeOnBumpCanvas(
  ctx: CanvasRenderingContext2D,
  stroke: IcingStroke,
): void {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  traceSmoothStrokePath(ctx, stroke.points);
  ctx.strokeStyle = 'rgb(140, 140, 140)';
  ctx.lineWidth = stroke.radiusPx * 1.12;
  ctx.stroke();

  traceSmoothStrokePath(ctx, stroke.points);
  ctx.strokeStyle = 'rgb(188, 188, 188)';
  ctx.lineWidth = stroke.radiusPx * 0.86;
  ctx.stroke();

  traceSmoothStrokePath(ctx, stroke.points);
  ctx.strokeStyle = 'rgb(218, 218, 218)';
  ctx.lineWidth = stroke.radiusPx * 0.48;
  ctx.stroke();

  ctx.restore();
}

function drawStrokeOnRoughnessCanvas(
  ctx: CanvasRenderingContext2D,
  stroke: IcingStroke,
): void {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  traceSmoothStrokePath(ctx, stroke.points);
  ctx.strokeStyle = 'rgb(90, 90, 90)';
  ctx.lineWidth = stroke.radiusPx;
  ctx.stroke();

  ctx.restore();
}

// =====================================================================
// Piped Whipped Cream Borders (Scallop Lace & 3D Shell Piping)
// =====================================================================

interface CreamNode {
  x: number;
  y: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
}

function sampleCreamNodes(
  points: Array<{ x: number; y: number }>,
  spacing: number,
  closed: boolean,
): CreamNode[] {
  if (points.length === 0) return [];
  if (points.length === 1) {
    return [{ x: points[0].x, y: points[0].y, tx: 1, ty: 0, nx: 0, ny: 1 }];
  }

  const segPoints = closed ? [...points, points[0]] : points;
  const cumLen: number[] = [0];
  let total = 0;
  for (let i = 0; i < segPoints.length - 1; i++) {
    total += Math.hypot(
      segPoints[i + 1].x - segPoints[i].x,
      segPoints[i + 1].y - segPoints[i].y,
    );
    cumLen.push(total);
  }

  if (total < 1) {
    return [{ x: points[0].x, y: points[0].y, tx: 1, ty: 0, nx: 0, ny: 1 }];
  }

  const count = Math.max(2, Math.round(total / spacing));
  const sampled: Array<{ x: number; y: number }> = [];
  let segIdx = 0;

  for (let i = 0; i <= (closed ? count - 1 : count); i++) {
    const target = closed ? (i / count) * total : (i / count) * total;
    while (segIdx < segPoints.length - 2 && cumLen[segIdx + 1] < target) {
      segIdx++;
    }
    const startD = cumLen[segIdx];
    const endD = cumLen[segIdx + 1];
    const span = Math.max(endD - startD, 1e-5);
    const t = (target - startD) / span;
    sampled.push({
      x: segPoints[segIdx].x + (segPoints[segIdx + 1].x - segPoints[segIdx].x) * t,
      y: segPoints[segIdx].y + (segPoints[segIdx + 1].y - segPoints[segIdx].y) * t,
    });
  }

  return sampled.map((pt, idx) => {
    const prev = closed
      ? sampled[(idx - 1 + sampled.length) % sampled.length]
      : sampled[Math.max(0, idx - 1)];
    const next = closed
      ? sampled[(idx + 1) % sampled.length]
      : sampled[Math.min(sampled.length - 1, idx + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    return {
      x: pt.x,
      y: pt.y,
      tx,
      ty,
      nx: -ty,
      ny: tx,
    };
  });
}

function drawCreamStrokeOnColorCanvas(
  ctx: CanvasRenderingContext2D,
  stroke: CreamStroke,
): void {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const shadowCol = adjustHexColor(stroke.color, -0.2);
  const rimShadowCol = adjustHexColor(stroke.color, -0.14);
  const highlightCol = adjustHexColor(stroke.color, 0.48);
  const ridgeCol = adjustHexColor(stroke.color, 0.62);

  if (stroke.style === 'scallop') {
    const nodes = sampleCreamNodes(stroke.points, 12.5, stroke.closed);

    // 1. Soft baked shadow beneath the ruffled cream cord
    traceSmoothStrokePath(ctx, stroke.points, stroke.closed);
    ctx.strokeStyle = 'rgba(68, 36, 16, 0.22)';
    ctx.lineWidth = 30;
    ctx.stroke();

    // 2. Central plush cream cord
    traceSmoothStrokePath(ctx, stroke.points, stroke.closed);
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = 20;
    ctx.stroke();

    // 3. Alternating scalloped lace lobes fanning out along the path normal
    nodes.forEach((node, idx) => {
      const side = idx % 2 === 0 ? 1 : -1;
      const offsetDist = 8.5 * side;
      const cx = node.x + node.nx * offsetDist;
      const cy = node.y + node.ny * offsetDist;
      const r = 13.5;

      // Subtle lobe drop shadow
      ctx.fillStyle = 'rgba(68, 36, 16, 0.14)';
      ctx.beginPath();
      ctx.arc(cx + 1.5, cy + 2.2, r * 1.03, 0, Math.PI * 2);
      ctx.fill();

      // Plump spherical buttercream dome gradient
      const grad = ctx.createRadialGradient(
        cx - r * 0.28,
        cy - r * 0.3,
        r * 0.1,
        cx,
        cy,
        r,
      );
      grad.addColorStop(0, highlightCol);
      grad.addColorStop(0.55, stroke.color);
      grad.addColorStop(1, rimShadowCol);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Delicate star-nozzle piping crease radiating outward
      ctx.strokeStyle = ridgeCol;
      ctx.lineWidth = 1.8;
      for (let k = -1; k <= 1; k++) {
        const fanAngle =
          Math.atan2(node.ny * side, node.nx * side) + k * 0.42;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(fanAngle) * 2, cy + Math.sin(fanAngle) * 2);
        ctx.lineTo(
          cx + Math.cos(fanAngle) * (r * 0.72),
          cy + Math.sin(fanAngle) * (r * 0.72),
        );
        ctx.stroke();
      }
    });
  } else {
    // 'shell': Classic overlapping whipped-cream shell border along path tangent
    const nodes = sampleCreamNodes(stroke.points, 17, stroke.closed);

    for (const node of nodes) {
      const angle = Math.atan2(node.ty, node.tx);
      ctx.save();
      ctx.translate(node.x, node.y);
      ctx.rotate(angle);

      const shellLen = 25;
      const shellW = 14.5;

      // Contact shadow
      ctx.fillStyle = 'rgba(68, 36, 16, 0.2)';
      ctx.beginPath();
      ctx.moveTo(-shellLen * 0.48 + 1.5, 2.5);
      ctx.bezierCurveTo(
        -shellLen * 0.1 + 1.5,
        -shellW + 2.5,
        shellLen * 0.56 + 1.5,
        -shellW * 0.78 + 2.5,
        shellLen * 0.54 + 1.5,
        2.5,
      );
      ctx.bezierCurveTo(
        shellLen * 0.56 + 1.5,
        shellW * 0.78 + 2.5,
        -shellLen * 0.1 + 1.5,
        shellW + 2.5,
        -shellLen * 0.48 + 1.5,
        2.5,
      );
      ctx.fill();

      // Shell body gradient
      const grad = ctx.createRadialGradient(-2, -3.5, 1.5, 2, 0, shellW * 1.35);
      grad.addColorStop(0, highlightCol);
      grad.addColorStop(0.58, stroke.color);
      grad.addColorStop(1, shadowCol);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-shellLen * 0.48, 0);
      ctx.bezierCurveTo(
        -shellLen * 0.1,
        -shellW,
        shellLen * 0.56,
        -shellW * 0.78,
        shellLen * 0.54,
        0,
      );
      ctx.bezierCurveTo(
        shellLen * 0.56,
        shellW * 0.78,
        -shellLen * 0.1,
        shellW,
        -shellLen * 0.48,
        0,
      );
      ctx.fill();

      // Three fluted piping ridges converging to tail
      ctx.strokeStyle = ridgeCol;
      ctx.lineWidth = 1.8;
      for (const offset of [-4.5, 0, 4.5]) {
        ctx.beginPath();
        ctx.moveTo(-shellLen * 0.34, offset * 0.25);
        ctx.quadraticCurveTo(shellLen * 0.12, offset * 1.15, shellLen * 0.38, offset * 0.65);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  ctx.restore();
}

function drawCreamStrokeOnBumpCanvas(
  ctx: CanvasRenderingContext2D,
  stroke: CreamStroke,
): void {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (stroke.style === 'scallop') {
    const nodes = sampleCreamNodes(stroke.points, 12.5, stroke.closed);

    traceSmoothStrokePath(ctx, stroke.points, stroke.closed);
    ctx.strokeStyle = 'rgb(200, 200, 200)';
    ctx.lineWidth = 22;
    ctx.stroke();

    nodes.forEach((node, idx) => {
      const side = idx % 2 === 0 ? 1 : -1;
      const cx = node.x + node.nx * (8.5 * side);
      const cy = node.y + node.ny * (8.5 * side);
      const r = 13.5;

      // Extra-plump dome bump (taller than thin icing)
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, 'rgb(255, 255, 255)');
      grad.addColorStop(0.55, 'rgb(240, 240, 240)');
      grad.addColorStop(1, 'rgb(176, 176, 176)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    const nodes = sampleCreamNodes(stroke.points, 17, stroke.closed);
    for (const node of nodes) {
      const angle = Math.atan2(node.ty, node.tx);
      ctx.save();
      ctx.translate(node.x, node.y);
      ctx.rotate(angle);

      const shellLen = 25;
      const shellW = 14.5;
      const grad = ctx.createRadialGradient(1, 0, 1, 2, 0, shellW * 1.25);
      grad.addColorStop(0, 'rgb(255, 255, 255)');
      grad.addColorStop(0.55, 'rgb(238, 238, 238)');
      grad.addColorStop(1, 'rgb(174, 174, 174)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-shellLen * 0.48, 0);
      ctx.bezierCurveTo(
        -shellLen * 0.1,
        -shellW,
        shellLen * 0.56,
        -shellW * 0.78,
        shellLen * 0.54,
        0,
      );
      ctx.bezierCurveTo(
        shellLen * 0.56,
        shellW * 0.78,
        -shellLen * 0.1,
        shellW,
        -shellLen * 0.48,
        0,
      );
      ctx.fill();

      ctx.restore();
    }
  }

  ctx.restore();
}

function drawCreamStrokeOnRoughnessCanvas(
  ctx: CanvasRenderingContext2D,
  stroke: CreamStroke,
): void {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const nodes = sampleCreamNodes(
    stroke.points,
    stroke.style === 'scallop' ? 12.5 : 17,
    stroke.closed,
  );
  ctx.fillStyle = 'rgb(138, 138, 138)';
  for (const node of nodes) {
    ctx.beginPath();
    ctx.arc(node.x, node.y, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// =====================================================================
// Sprinkles (Jimmies & 3D Silver Sugar Pearls)
// =====================================================================

function drawSprinkleOnColorCanvas(
  ctx: CanvasRenderingContext2D,
  item: SprinkleItem,
): void {
  ctx.save();
  if (item.kind === 'jimmie') {
    ctx.translate(item.x, item.y);
    ctx.rotate(item.angle);
    ctx.lineCap = 'round';
    const halfLen = item.sizePx * 0.5;

    ctx.beginPath();
    ctx.moveTo(-halfLen, 2.2);
    ctx.lineTo(halfLen, 2.2);
    ctx.strokeStyle = 'rgba(55, 28, 12, 0.22)';
    ctx.lineWidth = 8.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.lineTo(halfLen, 0);
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 7.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-halfLen * 0.72, -1.3);
    ctx.lineTo(halfLen * 0.72, -1.3);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 2.0;
    ctx.stroke();
  } else {
    const r = item.sizePx;

    ctx.fillStyle = 'rgba(52, 26, 12, 0.28)';
    ctx.beginPath();
    ctx.arc(item.x + 1.5, item.y + 2.2, r * 1.04, 0, Math.PI * 2);
    ctx.fill();

    const grad = ctx.createRadialGradient(
      item.x - r * 0.34,
      item.y - r * 0.34,
      r * 0.08,
      item.x,
      item.y,
      r,
    );
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.28, '#EDF2F7');
    grad.addColorStop(0.68, '#A9B4C2');
    grad.addColorStop(1, '#687382');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(item.x, item.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSprinkleOnBumpCanvas(
  ctx: CanvasRenderingContext2D,
  item: SprinkleItem,
): void {
  ctx.save();
  if (item.kind === 'jimmie') {
    ctx.translate(item.x, item.y);
    ctx.rotate(item.angle);
    ctx.lineCap = 'round';
    const halfLen = item.sizePx * 0.5;

    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.lineTo(halfLen, 0);
    ctx.strokeStyle = 'rgb(212, 212, 212)';
    ctx.lineWidth = 9.0;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.lineTo(halfLen, 0);
    ctx.strokeStyle = 'rgb(255, 255, 255)';
    ctx.lineWidth = 5.4;
    ctx.stroke();
  } else {
    const r = item.sizePx;
    const grad = ctx.createRadialGradient(item.x, item.y, 0, item.x, item.y, r);
    grad.addColorStop(0, 'rgb(255, 255, 255)');
    grad.addColorStop(0.65, 'rgb(232, 232, 232)');
    grad.addColorStop(1, 'rgb(152, 152, 152)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(item.x, item.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSprinkleOnRoughnessCanvas(
  ctx: CanvasRenderingContext2D,
  item: SprinkleItem,
): void {
  ctx.save();
  if (item.kind === 'jimmie') {
    ctx.translate(item.x, item.y);
    ctx.rotate(item.angle);
    ctx.lineCap = 'round';
    const halfLen = item.sizePx * 0.5;
    ctx.beginPath();
    ctx.moveTo(-halfLen, 0);
    ctx.lineTo(halfLen, 0);
    ctx.strokeStyle = 'rgb(52, 52, 52)';
    ctx.lineWidth = 8.0;
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgb(30, 30, 30)';
    ctx.beginPath();
    ctx.arc(item.x, item.y, item.sizePx, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// =====================================================================
// Christmas Sugar Charms (Snowflake, Star, Candy Cane)
// =====================================================================

function traceRoundedStarPath(
  ctx: CanvasRenderingContext2D,
  outerR: number,
  innerR: number,
  points = 5,
): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / points;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function traceSnowflakeBranches(
  ctx: CanvasRenderingContext2D,
  r: number,
): void {
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(cos * r, sin * r);
    ctx.stroke();

    // Two side crystalline chevrons
    const branchBase = r * 0.56;
    const branchLen = r * 0.34;
    for (const s of [-1, 1]) {
      const bAngle = angle + s * 0.72;
      ctx.beginPath();
      ctx.moveTo(cos * branchBase, sin * branchBase);
      ctx.lineTo(
        cos * branchBase + Math.cos(bAngle) * branchLen,
        sin * branchBase + Math.sin(bAngle) * branchLen,
      );
      ctx.stroke();
    }
  }
}

function traceCandyCanePath(ctx: CanvasRenderingContext2D, r: number): void {
  const hookR = r * 0.36;
  const hookCx = -r * 0.04;
  const hookCy = -r * 0.32;
  ctx.beginPath();
  ctx.arc(hookCx, hookCy, hookR, Math.PI * 1.05, Math.PI * 2, false);
  ctx.lineTo(hookCx + hookR, r * 0.72);
}

function drawSugarCharmOnColorCanvas(
  ctx: CanvasRenderingContext2D,
  item: SugarCharmItem,
): void {
  const r = item.sizePx;
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.angle);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (item.kind === 'snowflake') {
    // Contact shadow
    ctx.save();
    ctx.translate(2, 3);
    ctx.strokeStyle = 'rgba(54, 28, 14, 0.25)';
    ctx.lineWidth = r * 0.26;
    traceSnowflakeBranches(ctx, r);
    ctx.restore();

    // Ice-blue sugar plaque outline
    ctx.strokeStyle = '#93C5FD';
    ctx.lineWidth = r * 0.26;
    traceSnowflakeBranches(ctx, r);

    // Crisp snowy white raised crystal
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = r * 0.16;
    traceSnowflakeBranches(ctx, r);

    // Sparkling ice-blue center jewel
    const centerGrad = ctx.createRadialGradient(-2, -2, 1, 0, 0, r * 0.26);
    centerGrad.addColorStop(0, '#FFFFFF');
    centerGrad.addColorStop(0.55, '#BAE6FD');
    centerGrad.addColorStop(1, '#38BDF8');
    ctx.fillStyle = centerGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.kind === 'star') {
    // Drop shadow
    ctx.save();
    ctx.translate(2, 3);
    traceRoundedStarPath(ctx, r * 1.02, r * 0.48, 5);
    ctx.fillStyle = 'rgba(54, 28, 14, 0.28)';
    ctx.fill();
    ctx.restore();

    // Warm golden candy base with rounded caramel-red edge
    traceRoundedStarPath(ctx, r, r * 0.46, 5);
    const starGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.22, r * 0.08, 0, 0, r);
    starGrad.addColorStop(0, '#FFF5B8');
    starGrad.addColorStop(0.45, '#F6C324');
    starGrad.addColorStop(1, '#D98218');
    ctx.fillStyle = starGrad;
    ctx.fill();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = '#C84B31';
    ctx.stroke();

    // Inner miniature star gleam
    traceRoundedStarPath(ctx, r * 0.44, r * 0.21, 5);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
    ctx.fill();
  } else {
    // 'candycane': Classic red & white striped J-hook sugar plaque
    const caneWidth = r * 0.42;

    // Shadow
    ctx.save();
    ctx.translate(2.5, 3.2);
    ctx.strokeStyle = 'rgba(54, 28, 14, 0.28)';
    ctx.lineWidth = caneWidth + 3;
    traceCandyCanePath(ctx, r);
    ctx.stroke();
    ctx.restore();

    // Berry-red outline
    ctx.strokeStyle = '#B91C1C';
    ctx.lineWidth = caneWidth + 3.5;
    traceCandyCanePath(ctx, r);
    ctx.stroke();

    // Crisp peppermint white body
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = caneWidth;
    traceCandyCanePath(ctx, r);
    ctx.stroke();

    // Clipped diagonal red peppermint stripes
    ctx.save();
    traceCandyCanePath(ctx, r);
    ctx.strokeStyle = 'transparent';
    // Mask stripes onto cane using source-atop on an inline strip pattern via dashes
    ctx.setLineDash([r * 0.26, r * 0.28]);
    ctx.lineDashOffset = r * 0.1;
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#D63638';
    ctx.lineWidth = caneWidth * 0.92;
    traceCandyCanePath(ctx, r);
    ctx.stroke();
    ctx.restore();

    // Subtle specular gloss streak along cane
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = Math.max(2, caneWidth * 0.18);
    ctx.save();
    ctx.translate(-caneWidth * 0.16, -caneWidth * 0.1);
    traceCandyCanePath(ctx, r * 0.96);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawSugarCharmOnBumpCanvas(
  ctx: CanvasRenderingContext2D,
  item: SugarCharmItem,
): void {
  const r = item.sizePx;
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.angle);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (item.kind === 'snowflake') {
    ctx.strokeStyle = 'rgb(212, 212, 212)';
    ctx.lineWidth = r * 0.26;
    traceSnowflakeBranches(ctx, r);

    ctx.strokeStyle = 'rgb(255, 255, 255)';
    ctx.lineWidth = r * 0.14;
    traceSnowflakeBranches(ctx, r);

    ctx.fillStyle = 'rgb(255, 255, 255)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.kind === 'star') {
    traceRoundedStarPath(ctx, r, r * 0.46, 5);
    const grad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
    grad.addColorStop(0, 'rgb(255, 255, 255)');
    grad.addColorStop(0.65, 'rgb(236, 236, 236)');
    grad.addColorStop(1, 'rgb(198, 198, 198)');
    ctx.fillStyle = grad;
    ctx.fill();
  } else {
    const caneWidth = r * 0.42;
    ctx.strokeStyle = 'rgb(204, 204, 204)';
    ctx.lineWidth = caneWidth + 3;
    traceCandyCanePath(ctx, r);
    ctx.stroke();

    ctx.strokeStyle = 'rgb(255, 255, 255)';
    ctx.lineWidth = caneWidth * 0.65;
    traceCandyCanePath(ctx, r);
    ctx.stroke();
  }

  ctx.restore();
}

function drawSugarCharmOnRoughnessCanvas(
  ctx: CanvasRenderingContext2D,
  item: SugarCharmItem,
): void {
  const r = item.sizePx;
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.rotate(item.angle);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgb(44, 44, 44)';
  ctx.strokeStyle = 'rgb(44, 44, 44)';

  if (item.kind === 'snowflake') {
    ctx.lineWidth = r * 0.26;
    traceSnowflakeBranches(ctx, r);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.kind === 'star') {
    traceRoundedStarPath(ctx, r, r * 0.46, 5);
    ctx.fill();
  } else {
    ctx.lineWidth = r * 0.42 + 3;
    traceCandyCanePath(ctx, r);
    ctx.stroke();
  }

  ctx.restore();
}

// =====================================================================
// IcingCanvasManager
// =====================================================================

export class IcingCanvasManager {
  public readonly colorCanvas: HTMLCanvasElement;
  public readonly bumpCanvas: HTMLCanvasElement;
  public readonly roughnessCanvas: HTMLCanvasElement;

  public readonly colorTexture: THREE.CanvasTexture;
  public readonly bumpTexture: THREE.CanvasTexture;
  public readonly roughnessTexture: THREE.CanvasTexture;

  private readonly colorCtx: CanvasRenderingContext2D;
  private readonly bumpCtx: CanvasRenderingContext2D;
  private readonly roughCtx: CanvasRenderingContext2D;

  private readonly committedColorCanvas: HTMLCanvasElement;
  private readonly committedBumpCanvas: HTMLCanvasElement;
  private readonly committedRoughCanvas: HTMLCanvasElement;
  private readonly committedColorCtx: CanvasRenderingContext2D;
  private readonly committedBumpCtx: CanvasRenderingContext2D;
  private readonly committedRoughCtx: CanvasRenderingContext2D;

  private readonly speckleCanvas: HTMLCanvasElement;
  private readonly bumpBaseCanvas: HTMLCanvasElement;

  private actions: DecorationAction[] = [];
  private activeStroke: IcingStroke | null = null;
  private activeCreamStroke: CreamStroke | null = null;
  private hasRestoredSnapshot = false;
  private bakedBaseHex = '#F3DFC1';
  private useBakedBaseInTexture = false;

  constructor(maxAnisotropy: number) {
    this.colorCanvas = document.createElement('canvas');
    this.colorCanvas.width = ICING_CANVAS_SIZE;
    this.colorCanvas.height = ICING_CANVAS_SIZE;
    this.colorCtx = this.colorCanvas.getContext('2d')!;

    this.bumpCanvas = document.createElement('canvas');
    this.bumpCanvas.width = ICING_CANVAS_SIZE;
    this.bumpCanvas.height = ICING_CANVAS_SIZE;
    this.bumpCtx = this.bumpCanvas.getContext('2d')!;

    this.roughnessCanvas = document.createElement('canvas');
    this.roughnessCanvas.width = ICING_CANVAS_SIZE;
    this.roughnessCanvas.height = ICING_CANVAS_SIZE;
    this.roughCtx = this.roughnessCanvas.getContext('2d')!;

    this.committedColorCanvas = document.createElement('canvas');
    this.committedColorCanvas.width = ICING_CANVAS_SIZE;
    this.committedColorCanvas.height = ICING_CANVAS_SIZE;
    this.committedColorCtx = this.committedColorCanvas.getContext('2d')!;

    this.committedBumpCanvas = document.createElement('canvas');
    this.committedBumpCanvas.width = ICING_CANVAS_SIZE;
    this.committedBumpCanvas.height = ICING_CANVAS_SIZE;
    this.committedBumpCtx = this.committedBumpCanvas.getContext('2d')!;

    this.committedRoughCanvas = document.createElement('canvas');
    this.committedRoughCanvas.width = ICING_CANVAS_SIZE;
    this.committedRoughCanvas.height = ICING_CANVAS_SIZE;
    this.committedRoughCtx = this.committedRoughCanvas.getContext('2d')!;

    const dough = createDoughBaseCanvases();
    this.speckleCanvas = dough.speckleCanvas;
    this.bumpBaseCanvas = dough.bumpBaseCanvas;

    this.colorTexture = new THREE.CanvasTexture(this.colorCanvas);
    this.colorTexture.colorSpace = THREE.SRGBColorSpace;
    this.colorTexture.anisotropy = maxAnisotropy;

    this.bumpTexture = new THREE.CanvasTexture(this.bumpCanvas);
    this.bumpTexture.anisotropy = maxAnisotropy;

    this.roughnessTexture = new THREE.CanvasTexture(this.roughnessCanvas);
    this.roughnessTexture.anisotropy = maxAnisotropy;

    this.composeTextures();
  }

  public getActionCount(): number {
    return this.actions.length;
  }

  public hasIcing(): boolean {
    return (
      this.hasRestoredSnapshot ||
      this.actions.length > 0 ||
      this.activeStroke !== null ||
      this.activeCreamStroke !== null
    );
  }

  public setBakedAppearance(
    bakedBaseHex: string,
    bakeIntoTexture: boolean,
  ): void {
    const needsRedraw =
      this.bakedBaseHex !== bakedBaseHex ||
      this.useBakedBaseInTexture !== bakeIntoTexture;
    this.bakedBaseHex = bakedBaseHex;
    this.useBakedBaseInTexture = bakeIntoTexture || this.hasIcing();
    if (needsRedraw) {
      this.composeTextures();
    }
  }

  public beginStroke(
    x: number,
    y: number,
    color: string,
    brushSize: IcingBrushSize,
  ): void {
    this.useBakedBaseInTexture = true;
    this.activeStroke = {
      color,
      radiusPx: getBrushDiameterPx(brushSize),
      points: [{ x, y }],
    };
    this.composeTextures();
  }

  public extendStroke(x: number, y: number): boolean {
    if (!this.activeStroke) return false;
    const pts = this.activeStroke.points;
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(x - prev.x, y - prev.y) < 1.8) {
      return false;
    }
    pts.push({ x, y });
    this.composeTextures();
    return true;
  }

  public endStroke(): number {
    if (!this.activeStroke) return this.actions.length;
    const finished = this.activeStroke;
    this.activeStroke = null;
    this.actions.push({ type: 'stroke', stroke: finished });

    drawStrokeOnColorCanvas(this.committedColorCtx, finished);
    drawStrokeOnBumpCanvas(this.committedBumpCtx, finished);
    drawStrokeOnRoughnessCanvas(this.committedRoughCtx, finished);

    this.composeTextures();
    return this.actions.length;
  }

  public beginCreamStroke(
    x: number,
    y: number,
    color: string,
    style: CreamStyle,
  ): void {
    this.useBakedBaseInTexture = true;
    this.activeCreamStroke = {
      color,
      style,
      closed: false,
      points: [{ x, y }],
    };
    this.composeTextures();
  }

  public extendCreamStroke(x: number, y: number): boolean {
    if (!this.activeCreamStroke) return false;
    const pts = this.activeCreamStroke.points;
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(x - prev.x, y - prev.y) < 3.5) {
      return false;
    }
    pts.push({ x, y });
    this.composeTextures();
    return true;
  }

  public endCreamStroke(): number {
    if (!this.activeCreamStroke) return this.actions.length;
    const finished = this.activeCreamStroke;
    this.activeCreamStroke = null;
    this.actions.push({ type: 'cream', stroke: finished });

    drawCreamStrokeOnColorCanvas(this.committedColorCtx, finished);
    drawCreamStrokeOnBumpCanvas(this.committedBumpCtx, finished);
    drawCreamStrokeOnRoughnessCanvas(this.committedRoughCtx, finished);

    this.composeTextures();
    return this.actions.length;
  }

  public addAutoCreamBorder(
    contourPoints: Array<{ x: number; y: number }>,
    color: string,
    style: CreamStyle,
  ): number {
    if (contourPoints.length < 3) return this.actions.length;
    this.useBakedBaseInTexture = true;
    const stroke: CreamStroke = {
      color,
      style,
      closed: true,
      points: contourPoints,
    };
    this.actions.push({ type: 'cream', stroke });

    drawCreamStrokeOnColorCanvas(this.committedColorCtx, stroke);
    drawCreamStrokeOnBumpCanvas(this.committedBumpCtx, stroke);
    drawCreamStrokeOnRoughnessCanvas(this.committedRoughCtx, stroke);

    this.composeTextures();
    return this.actions.length;
  }

  public addSugarCharm(x: number, y: number, kind: SugarCharmId): number {
    this.useBakedBaseInTexture = true;
    const item: SugarCharmItem = {
      kind,
      x,
      y,
      sizePx: kind === 'candycane' ? 40 : 36,
      angle: (Math.random() - 0.5) * 0.45,
    };
    this.actions.push({ type: 'charms', items: [item] });

    drawSugarCharmOnColorCanvas(this.committedColorCtx, item);
    drawSugarCharmOnBumpCanvas(this.committedBumpCtx, item);
    drawSugarCharmOnRoughnessCanvas(this.committedRoughCtx, item);

    this.composeTextures();
    return this.actions.length;
  }

  public addSugarCharmBatch(
    points: Array<{ x: number; y: number }>,
    kind: SugarCharmId,
  ): number {
    if (points.length === 0) return this.actions.length;
    this.useBakedBaseInTexture = true;

    const items: SugarCharmItem[] = points.map((pt) => ({
      kind,
      x: pt.x,
      y: pt.y,
      sizePx: (kind === 'candycane' ? 37 : 33) + Math.random() * 6,
      angle: (Math.random() - 0.5) * 0.9,
    }));

    this.actions.push({ type: 'charms', items });
    for (const item of items) {
      drawSugarCharmOnColorCanvas(this.committedColorCtx, item);
      drawSugarCharmOnBumpCanvas(this.committedBumpCtx, item);
      drawSugarCharmOnRoughnessCanvas(this.committedRoughCtx, item);
    }

    this.composeTextures();
    return this.actions.length;
  }

  public addSprinkleBatch(points: Array<{ x: number; y: number }>): number {
    if (points.length === 0) return this.actions.length;
    this.useBakedBaseInTexture = true;

    const items: SprinkleItem[] = points.map((pt) => {
      const isPearl = Math.random() < 0.32;
      if (isPearl) {
        return {
          kind: 'pearl',
          x: pt.x,
          y: pt.y,
          color: '#E6ECF2',
          sizePx: 6.5 + Math.random() * 3.8,
          angle: 0,
        };
      }
      const color =
        SPRINKLE_COLORS[Math.floor(Math.random() * SPRINKLE_COLORS.length)];
      return {
        kind: 'jimmie',
        x: pt.x,
        y: pt.y,
        color,
        sizePx: 18 + Math.random() * 10,
        angle: Math.random() * Math.PI,
      };
    });

    this.actions.push({ type: 'sprinkles', items });
    for (const item of items) {
      drawSprinkleOnColorCanvas(this.committedColorCtx, item);
      drawSprinkleOnBumpCanvas(this.committedBumpCtx, item);
      drawSprinkleOnRoughnessCanvas(this.committedRoughCtx, item);
    }

    this.composeTextures();
    return this.actions.length;
  }

  public undo(): number {
    if (this.activeStroke || this.activeCreamStroke) {
      this.activeStroke = null;
      this.activeCreamStroke = null;
    } else if (this.actions.length > 0) {
      this.actions.pop();
    }
    this.rebuildCommittedLayers();
    this.composeTextures();
    return this.actions.length;
  }

  public clearAll(): number {
    this.activeStroke = null;
    this.activeCreamStroke = null;
    this.hasRestoredSnapshot = false;
    this.actions = [];
    this.rebuildCommittedLayers();
    this.composeTextures();
    return 0;
  }

  /**
   * Exports downscaled 512x512 JPEG DataURLs for color, bump, and roughness textures
   * so records fit comfortably within localStorage limits while preserving crisp 3D relief.
   */
  public exportScaledTextureDataUrls(
    bakedBaseHex: string,
    exportSize = 512,
  ): {
    colorTextureDataUrl: string;
    bumpTextureDataUrl: string;
    roughnessTextureDataUrl: string;
  } {
    const prevBase = this.bakedBaseHex;
    const prevUse = this.useBakedBaseInTexture;
    this.bakedBaseHex = bakedBaseHex;
    this.useBakedBaseInTexture = true;
    this.composeTextures();

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = exportSize;
    exportCanvas.height = exportSize;
    const ctx = exportCanvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.clearRect(0, 0, exportSize, exportSize);
    ctx.drawImage(this.colorCanvas, 0, 0, exportSize, exportSize);
    const colorTextureDataUrl = exportCanvas.toDataURL('image/jpeg', 0.88);

    ctx.clearRect(0, 0, exportSize, exportSize);
    ctx.drawImage(this.bumpCanvas, 0, 0, exportSize, exportSize);
    const bumpTextureDataUrl = exportCanvas.toDataURL('image/jpeg', 0.82);

    ctx.clearRect(0, 0, exportSize, exportSize);
    ctx.drawImage(this.roughnessCanvas, 0, 0, exportSize, exportSize);
    const roughnessTextureDataUrl = exportCanvas.toDataURL('image/jpeg', 0.76);

    this.bakedBaseHex = prevBase;
    this.useBakedBaseInTexture = prevUse || this.hasIcing();
    this.composeTextures();

    return {
      colorTextureDataUrl,
      bumpTextureDataUrl,
      roughnessTextureDataUrl,
    };
  }

  /**
   * Restores saved color, bump, and optional roughness textures onto the 3D cookie
   * for the Unbox View mode.
   */
  public async loadRestoredTextures(
    colorDataUrl: string,
    bumpDataUrl: string,
    roughnessDataUrl?: string,
  ): Promise<void> {
    const loadImage = (src: string): Promise<HTMLImageElement> =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Failed to decode saved texture'));
        img.src = src;
      });

    const [colorImg, bumpImg, roughImg] = await Promise.all([
      loadImage(colorDataUrl),
      loadImage(bumpDataUrl),
      roughnessDataUrl ? loadImage(roughnessDataUrl) : Promise.resolve(null),
    ]);

    this.activeStroke = null;
    this.activeCreamStroke = null;
    this.actions = [];
    this.hasRestoredSnapshot = true;
    this.useBakedBaseInTexture = true;

    this.committedColorCtx.clearRect(0, 0, ICING_CANVAS_SIZE, ICING_CANVAS_SIZE);
    this.committedColorCtx.drawImage(
      colorImg,
      0,
      0,
      ICING_CANVAS_SIZE,
      ICING_CANVAS_SIZE,
    );

    this.committedBumpCtx.clearRect(0, 0, ICING_CANVAS_SIZE, ICING_CANVAS_SIZE);
    this.committedBumpCtx.drawImage(
      bumpImg,
      0,
      0,
      ICING_CANVAS_SIZE,
      ICING_CANVAS_SIZE,
    );

    this.committedRoughCtx.clearRect(0, 0, ICING_CANVAS_SIZE, ICING_CANVAS_SIZE);
    if (roughImg) {
      this.committedRoughCtx.drawImage(
        roughImg,
        0,
        0,
        ICING_CANVAS_SIZE,
        ICING_CANVAS_SIZE,
      );
    }

    this.composeTextures();
  }

  private rebuildCommittedLayers(): void {
    this.committedColorCtx.clearRect(0, 0, ICING_CANVAS_SIZE, ICING_CANVAS_SIZE);
    this.committedBumpCtx.clearRect(0, 0, ICING_CANVAS_SIZE, ICING_CANVAS_SIZE);
    this.committedRoughCtx.clearRect(0, 0, ICING_CANVAS_SIZE, ICING_CANVAS_SIZE);

    for (const action of this.actions) {
      if (action.type === 'stroke') {
        drawStrokeOnColorCanvas(this.committedColorCtx, action.stroke);
        drawStrokeOnBumpCanvas(this.committedBumpCtx, action.stroke);
        drawStrokeOnRoughnessCanvas(this.committedRoughCtx, action.stroke);
      } else if (action.type === 'cream') {
        drawCreamStrokeOnColorCanvas(this.committedColorCtx, action.stroke);
        drawCreamStrokeOnBumpCanvas(this.committedBumpCtx, action.stroke);
        drawCreamStrokeOnRoughnessCanvas(this.committedRoughCtx, action.stroke);
      } else if (action.type === 'sprinkles') {
        for (const item of action.items) {
          drawSprinkleOnColorCanvas(this.committedColorCtx, item);
          drawSprinkleOnBumpCanvas(this.committedBumpCtx, item);
          drawSprinkleOnRoughnessCanvas(this.committedRoughCtx, item);
        }
      } else {
        for (const item of action.items) {
          drawSugarCharmOnColorCanvas(this.committedColorCtx, item);
          drawSugarCharmOnBumpCanvas(this.committedBumpCtx, item);
          drawSugarCharmOnRoughnessCanvas(this.committedRoughCtx, item);
        }
      }
    }
  }

  private composeTextures(): void {
    // 1. Color Canvas (1024x1024)
    this.colorCtx.fillStyle = this.useBakedBaseInTexture
      ? this.bakedBaseHex
      : '#FFFFFF';
    this.colorCtx.fillRect(0, 0, ICING_CANVAS_SIZE, ICING_CANVAS_SIZE);
    this.colorCtx.drawImage(
      this.speckleCanvas,
      0,
      0,
      ICING_CANVAS_SIZE,
      ICING_CANVAS_SIZE,
    );
    this.colorCtx.drawImage(this.committedColorCanvas, 0, 0);
    if (this.activeStroke) {
      drawStrokeOnColorCanvas(this.colorCtx, this.activeStroke);
    }
    if (this.activeCreamStroke) {
      drawCreamStrokeOnColorCanvas(this.colorCtx, this.activeCreamStroke);
    }
    this.colorTexture.needsUpdate = true;

    // 2. Bump Height Map Canvas (1024x1024)
    this.bumpCtx.drawImage(
      this.bumpBaseCanvas,
      0,
      0,
      ICING_CANVAS_SIZE,
      ICING_CANVAS_SIZE,
    );
    this.bumpCtx.drawImage(this.committedBumpCanvas, 0, 0);
    if (this.activeStroke) {
      drawStrokeOnBumpCanvas(this.bumpCtx, this.activeStroke);
    }
    if (this.activeCreamStroke) {
      drawCreamStrokeOnBumpCanvas(this.bumpCtx, this.activeCreamStroke);
    }
    this.bumpTexture.needsUpdate = true;

    // 3. Roughness Map Canvas (1024x1024)
    this.roughCtx.fillStyle = 'rgb(218, 218, 218)';
    this.roughCtx.fillRect(0, 0, ICING_CANVAS_SIZE, ICING_CANVAS_SIZE);
    this.roughCtx.drawImage(this.committedRoughCanvas, 0, 0);
    if (this.activeStroke) {
      drawStrokeOnRoughnessCanvas(this.roughCtx, this.activeStroke);
    }
    if (this.activeCreamStroke) {
      drawCreamStrokeOnRoughnessCanvas(this.roughCtx, this.activeCreamStroke);
    }
    this.roughnessTexture.needsUpdate = true;
  }

  public dispose(): void {
    this.colorTexture.dispose();
    this.bumpTexture.dispose();
    this.roughnessTexture.dispose();
  }
}
