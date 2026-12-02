import * as THREE from 'three';
import type { CookieShapeId } from '../types/cookie';

type FilletVertex = [x: number, y: number, radius: number];

/**
 * Builds a smooth, closed THREE.Shape by filleting every corner with quadratic Beziers.
 * Guarantees rounded clay-like contours without sharp creases or bevel self-intersection.
 */
function buildFilletedShape(vertices: FilletVertex[]): THREE.Shape {
  const shape = new THREE.Shape();
  const n = vertices.length;

  for (let i = 0; i < n; i++) {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];

    const dx1 = prev[0] - curr[0];
    const dy1 = prev[1] - curr[1];
    const len1 = Math.hypot(dx1, dy1) || 1;

    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];
    const len2 = Math.hypot(dx2, dy2) || 1;

    const t = Math.min(curr[2], len1 * 0.45, len2 * 0.45);

    const startX = curr[0] + (dx1 / len1) * t;
    const startY = curr[1] + (dy1 / len1) * t;
    const endX = curr[0] + (dx2 / len2) * t;
    const endY = curr[1] + (dy2 / len2) * t;

    if (i === 0) {
      shape.moveTo(startX, startY);
    } else {
      shape.lineTo(startX, startY);
    }

    shape.quadraticCurveTo(curr[0], curr[1], endX, endY);
  }

  shape.closePath();
  return shape;
}

export function createGingerbreadShape(): THREE.Shape {
  const vertices: FilletVertex[] = [
    // Top of rounded head
    [0.0, 1.46, 0.34],
    // Right cheek
    [0.54, 1.12, 0.32],
    // Right neck
    [0.30, 0.64, 0.16],
    // Right upper arm
    [0.82, 0.62, 0.18],
    // Right hand outer tip
    [1.26, 0.42, 0.24],
    // Right hand lower curve
    [1.04, 0.10, 0.22],
    // Right armpit
    [0.48, 0.18, 0.16],
    // Right waist/hip
    [0.52, -0.32, 0.18],
    // Right leg outer
    [0.80, -1.16, 0.24],
    // Right foot bottom
    [0.42, -1.38, 0.24],
    // Right inner leg
    [0.18, -0.82, 0.14],
    // Center arch
    [0.0, -0.52, 0.20],
    // Left inner leg
    [-0.18, -0.82, 0.14],
    // Left foot bottom
    [-0.42, -1.38, 0.24],
    // Left leg outer
    [-0.80, -1.16, 0.24],
    // Left waist/hip
    [-0.52, -0.32, 0.18],
    // Left armpit
    [-0.48, 0.18, 0.16],
    // Left hand lower curve
    [-1.04, 0.10, 0.22],
    // Left hand outer tip
    [-1.26, 0.42, 0.24],
    // Left upper arm
    [-0.82, 0.62, 0.18],
    // Left neck
    [-0.30, 0.64, 0.16],
    // Left cheek
    [-0.54, 1.12, 0.32],
  ];
  return buildFilletedShape(vertices);
}

export function createTreeShape(): THREE.Shape {
  const vertices: FilletVertex[] = [
    // Top pine tip
    [0.0, 1.48, 0.18],
    // Tier 1 right bough
    [0.64, 0.56, 0.18],
    // Tier 1 right notch
    [0.32, 0.58, 0.14],
    // Tier 2 right bough
    [0.98, -0.10, 0.20],
    // Tier 2 right notch
    [0.50, -0.06, 0.14],
    // Tier 3 right bough
    [1.28, -0.82, 0.22],
    // Trunk right top corner
    [0.32, -0.80, 0.14],
    // Trunk right bottom
    [0.30, -1.34, 0.16],
    // Trunk left bottom
    [-0.30, -1.34, 0.16],
    // Trunk left top corner
    [-0.32, -0.80, 0.14],
    // Tier 3 left bough
    [-1.28, -0.82, 0.22],
    // Tier 2 left notch
    [-0.50, -0.06, 0.14],
    // Tier 2 left bough
    [-0.98, -0.10, 0.20],
    // Tier 1 left notch
    [-0.32, 0.58, 0.14],
    // Tier 1 left bough
    [-0.64, 0.56, 0.18],
  ];
  return buildFilletedShape(vertices);
}

export function createStarShape(): THREE.Shape {
  const vertices: FilletVertex[] = [];
  const points = 5;
  const outerR = 1.46;
  const innerR = 0.74;

  for (let i = 0; i < points * 2; i++) {
    const isOuter = i % 2 === 0;
    const angle = Math.PI / 2 - (i * Math.PI) / points;
    const r = isOuter ? outerR : innerR;
    const fillet = isOuter ? 0.22 : 0.20;
    vertices.push([Math.cos(angle) * r, Math.sin(angle) * r, fillet]);
  }

  return buildFilletedShape(vertices);
}

export function createCookieMeshGeometry(shapeId: CookieShapeId): THREE.ExtrudeGeometry {
  let shape: THREE.Shape;
  switch (shapeId) {
    case 'gingerbread':
      shape = createGingerbreadShape();
      break;
    case 'tree':
      shape = createTreeShape();
      break;
    case 'star':
      shape = createStarShape();
      break;
  }

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.11,
    bevelSegments: 10,
    curveSegments: 36,
    steps: 1,
  };

  const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geometry.computeBoundingBox();
  geometry.center();
  geometry.computeVertexNormals();

  // Normalize UVs symmetrically into [0, 1] around bounding box center
  // Ensures 1:1 aspect ratio without clipping or offset across all cookie shapes
  const posAttr = geometry.attributes.position;
  const uvAttr = geometry.attributes.uv;
  if (posAttr && uvAttr && geometry.boundingBox) {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    geometry.boundingBox.getSize(size);
    geometry.boundingBox.getCenter(center);
    const span = Math.max(size.x, size.y, 0.001) * 1.06;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const u = THREE.MathUtils.clamp(0.5 + (x - center.x) / span, 0.01, 0.99);
      const v = THREE.MathUtils.clamp(0.5 + (y - center.y) / span, 0.01, 0.99);
      uvAttr.setXY(i, u, v);
    }
    uvAttr.needsUpdate = true;
  }

  return geometry;
}

export interface SurfaceUVTriangle {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  u2: number;
  v2: number;
  cumArea: number;
}

/**
 * Extracts flat top-face triangles (normal.z > 0.92) in normalized UV space
 * so randomly scattered sprinkles always land squarely on the cookie surface.
 */
export function buildTopSurfaceUVTriangles(
  geometry: THREE.ExtrudeGeometry,
): SurfaceUVTriangle[] {
  const posAttr = geometry.attributes.position;
  const normAttr = geometry.attributes.normal;
  const uvAttr = geometry.attributes.uv;
  if (!posAttr || !normAttr || !uvAttr) return [];

  const triangles: SurfaceUVTriangle[] = [];
  let totalArea = 0;

  const index = geometry.getIndex();
  const triCount = index ? index.count / 3 : posAttr.count / 3;

  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    const nz = (normAttr.getZ(i0) + normAttr.getZ(i1) + normAttr.getZ(i2)) / 3;
    if (nz < 0.92) continue;

    const u0 = uvAttr.getX(i0);
    const v0 = uvAttr.getY(i0);
    const u1 = uvAttr.getX(i1);
    const v1 = uvAttr.getY(i1);
    const u2 = uvAttr.getX(i2);
    const v2 = uvAttr.getY(i2);

    const area = Math.abs((u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0)) * 0.5;
    if (area < 1e-7) continue;

    totalArea += area;
    triangles.push({ u0, v0, u1, v1, u2, v2, cumArea: totalArea });
  }

  return triangles;
}

export function sampleCookieTopSurfaceUVs(
  triangles: SurfaceUVTriangle[],
  count: number,
  canvasSize: number,
): Array<{ x: number; y: number }> {
  const results: Array<{ x: number; y: number }> = [];
  if (triangles.length === 0) return results;

  const totalArea = triangles[triangles.length - 1].cumArea;

  for (let i = 0; i < count; i++) {
    const target = Math.random() * totalArea;
    // Binary search triangle by cumulative area
    let lo = 0;
    let hi = triangles.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (triangles[mid].cumArea < target) lo = mid + 1;
      else hi = mid;
    }

    const tri = triangles[lo];
    let r1 = Math.random();
    let r2 = Math.random();
    if (r1 + r2 > 1) {
      r1 = 1 - r1;
      r2 = 1 - r2;
    }
    const r0 = 1 - r1 - r2;

    // Slight pull toward cookie center (0.5, 0.5) by 4% so sprinkles avoid falling right on the outer bevel cliff
    const rawU = r0 * tri.u0 + r1 * tri.u1 + r2 * tri.u2;
    const rawV = r0 * tri.v0 + r1 * tri.v1 + r2 * tri.v2;
    const u = 0.5 + (rawU - 0.5) * 0.94;
    const v = 0.5 + (rawV - 0.5) * 0.94;

    results.push({
      x: u * canvasSize,
      y: (1 - v) * canvasSize,
    });
  }

  return results;
}

/**
 * Extracts the exact closed perimeter contour of the cookie's flat top cap in UV canvas coordinates
 * and insets it slightly so an auto-piped cream border sits cleanly along the cookie's upper rim.
 */
export function extractCookieRimContourUVs(
  geometry: THREE.ExtrudeGeometry,
  canvasSize: number,
  insetPx = 18,
): Array<{ x: number; y: number }> {
  const posAttr = geometry.attributes.position;
  const normAttr = geometry.attributes.normal;
  const uvAttr = geometry.attributes.uv;
  if (!posAttr || !normAttr || !uvAttr) return [];

  const index = geometry.getIndex();
  const triCount = index ? index.count / 3 : posAttr.count / 3;

  const keyToPoint = new Map<string, { x: number; y: number }>();
  const edgeCounts = new Map<
    string,
    { a: string; b: string; count: number }
  >();

  const toKey = (u: number, v: number): string => {
    const qu = Math.round(u * 10000);
    const qv = Math.round(v * 10000);
    const k = `${qu}_${qv}`;
    if (!keyToPoint.has(k)) {
      keyToPoint.set(k, {
        x: u * canvasSize,
        y: (1 - v) * canvasSize,
      });
    }
    return k;
  };

  const addEdge = (k1: string, k2: string) => {
    if (k1 === k2) return;
    const [a, b] = k1 < k2 ? [k1, k2] : [k2, k1];
    const edgeKey = `${a}|${b}`;
    const existing = edgeCounts.get(edgeKey);
    if (existing) {
      existing.count += 1;
    } else {
      edgeCounts.set(edgeKey, { a, b, count: 1 });
    }
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    const nz = (normAttr.getZ(i0) + normAttr.getZ(i1) + normAttr.getZ(i2)) / 3;
    if (nz < 0.92) continue;

    const k0 = toKey(uvAttr.getX(i0), uvAttr.getY(i0));
    const k1 = toKey(uvAttr.getX(i1), uvAttr.getY(i1));
    const k2 = toKey(uvAttr.getX(i2), uvAttr.getY(i2));

    addEdge(k0, k1);
    addEdge(k1, k2);
    addEdge(k2, k0);
  }

  const adj = new Map<string, string[]>();
  let startKey: string | null = null;
  for (const edge of edgeCounts.values()) {
    if (edge.count !== 1) continue;
    if (!startKey) startKey = edge.a;
    if (!adj.has(edge.a)) adj.set(edge.a, []);
    if (!adj.has(edge.b)) adj.set(edge.b, []);
    adj.get(edge.a)!.push(edge.b);
    adj.get(edge.b)!.push(edge.a);
  }

  if (!startKey || adj.size < 3) return [];

  const rawLoop: Array<{ x: number; y: number }> = [];
  const visited = new Set<string>();
  let curr: string | undefined = startKey;
  let prev: string | null = null;

  while (curr) {
    if (visited.has(curr)) break;
    visited.add(curr);
    const pt = keyToPoint.get(curr);
    if (pt) rawLoop.push(pt);

    const neighbors: string[] = adj.get(curr) ?? [];
    const next: string | undefined = neighbors.find(
      (n) => n !== prev && !visited.has(n),
    );
    prev = curr;
    curr = next;
  }

  if (rawLoop.length < 6) return rawLoop;

  // Compute signed shoelace area in canvas (y-down) space
  let signedArea = 0;
  for (let i = 0; i < rawLoop.length; i++) {
    const p0 = rawLoop[i];
    const p1 = rawLoop[(i + 1) % rawLoop.length];
    signedArea += p0.x * p1.y - p1.x * p0.y;
  }
  const normalSign = signedArea >= 0 ? 1 : -1;

  // Resample perimeter uniformly so scalloped puffs are evenly spaced
  const cumLengths: number[] = [0];
  let totalLen = 0;
  for (let i = 0; i < rawLoop.length; i++) {
    const p0 = rawLoop[i];
    const p1 = rawLoop[(i + 1) % rawLoop.length];
    totalLen += Math.hypot(p1.x - p0.x, p1.y - p0.y);
    cumLengths.push(totalLen);
  }

  const targetCount = Math.max(96, Math.round(totalLen / 14));
  const resampled: Array<{ x: number; y: number }> = [];
  let segIdx = 0;

  for (let s = 0; s < targetCount; s++) {
    const targetDist = (s / targetCount) * totalLen;
    while (segIdx < rawLoop.length - 1 && cumLengths[segIdx + 1] < targetDist) {
      segIdx++;
    }
    const segStart = cumLengths[segIdx];
    const segEnd = cumLengths[segIdx + 1];
    const span = Math.max(segEnd - segStart, 1e-5);
    const t = (targetDist - segStart) / span;
    const p0 = rawLoop[segIdx];
    const p1 = rawLoop[(segIdx + 1) % rawLoop.length];
    resampled.push({
      x: p0.x + (p1.x - p0.x) * t,
      y: p0.y + (p1.y - p0.y) * t,
    });
  }

  // Smooth inward inset so cream border sits gracefully inside the bevel rim
  const insetPts = resampled.map((pt, idx) => {
    const pPrev = resampled[(idx - 2 + resampled.length) % resampled.length];
    const pNext = resampled[(idx + 2) % resampled.length];
    const tx = pNext.x - pPrev.x;
    const ty = pNext.y - pPrev.y;
    const len = Math.hypot(tx, ty) || 1;
    const nx = (-ty / len) * normalSign;
    const ny = (tx / len) * normalSign;
    return {
      x: pt.x + nx * insetPx,
      y: pt.y + ny * insetPx,
    };
  });

  // 1-pass light smoothing to prevent acute notch pinching
  return insetPts.map((pt, idx) => {
    const prevPt = insetPts[(idx - 1 + insetPts.length) % insetPts.length];
    const nextPt = insetPts[(idx + 1) % insetPts.length];
    return {
      x: pt.x * 0.5 + (prevPt.x + nextPt.x) * 0.25,
      y: pt.y * 0.5 + (prevPt.y + nextPt.y) * 0.25,
    };
  });
}
