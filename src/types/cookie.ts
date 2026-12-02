import * as THREE from 'three';

export type CookieShapeId = 'gingerbread' | 'tree' | 'star';

export type StudioStep =
  | 'gate'
  | 'shape'
  | 'bake'
  | 'baked_ready'
  | 'icing'
  | 'card'
  | 'unbox';

export interface CookieShapeMeta {
  id: CookieShapeId;
  name: string;
  subtitle: string;
}

export const COOKIE_SHAPES: CookieShapeMeta[] = [
  {
    id: 'gingerbread',
    name: '薑餅人',
    subtitle: '經典圓潤手腳造型',
  },
  {
    id: 'tree',
    name: '聖誕樹',
    subtitle: '三層蓬鬆松葉輪廓',
  },
  {
    id: 'star',
    name: '聖誕星星',
    subtitle: '飽滿五角星願餅乾',
  },
];

export interface CookieCraftState {
  shape: CookieShapeId;
  bakeLevel: number;
  bakedColorHex: string;
  decorationCount?: number;
}

export type IcingMode = 'paint' | 'orbit';
export type IcingBrushSize = 'fine' | 'thick';
export type DecorationToolTab = 'icing' | 'cream' | 'toppings';

export interface IcingColorOption {
  id: 'white' | 'red' | 'green' | 'gold';
  name: string;
  hex: string;
}

export const ICING_COLORS: IcingColorOption[] = [
  { id: 'white', name: '純白', hex: '#FFFFFF' },
  { id: 'red', name: '聖誕紅', hex: '#D63638' },
  { id: 'green', name: '冬青綠', hex: '#2E7D32' },
  { id: 'gold', name: '金黃', hex: '#F4B400' },
];

export type CreamStyle = 'scallop' | 'shell';

export interface CreamColorOption {
  id: 'cream_white' | 'strawberry_pink' | 'matcha_green' | 'caramel_latte';
  name: string;
  hex: string;
}

export const CREAM_COLORS: CreamColorOption[] = [
  { id: 'cream_white', name: '純白奶油', hex: '#FFFDF9' },
  { id: 'strawberry_pink', name: '草莓粉紅', hex: '#F4A6B8' },
  { id: 'matcha_green', name: '抹茶冬青綠', hex: '#7FB069' },
  { id: 'caramel_latte', name: '焦糖奶咖', hex: '#C68B59' },
];

export type SugarCharmId = 'snowflake' | 'star' | 'candycane';

export interface SugarCharmOption {
  id: SugarCharmId;
  name: string;
  emoji: string;
  accentHex: string;
}

export const SUGAR_CHARMS: SugarCharmOption[] = [
  {
    id: 'snowflake',
    name: '雪花糖片',
    emoji: '❄️',
    accentHex: '#7DD3FC',
  },
  {
    id: 'star',
    name: '星星糖片',
    emoji: '⭐',
    accentHex: '#F4B400',
  },
  {
    id: 'candycane',
    name: '拐杖糖糖片',
    emoji: '🍬',
    accentHex: '#D63638',
  },
];

export interface IcingStroke {
  color: string;
  radiusPx: number;
  points: Array<{ x: number; y: number }>;
}

export interface CreamStroke {
  color: string;
  style: CreamStyle;
  closed: boolean;
  points: Array<{ x: number; y: number }>;
}

export interface SprinkleItem {
  kind: 'jimmie' | 'pearl';
  x: number;
  y: number;
  color: string;
  sizePx: number;
  angle: number;
}

export interface SugarCharmItem {
  kind: SugarCharmId;
  x: number;
  y: number;
  sizePx: number;
  angle: number;
}

export const BAKE_COLOR_RAW = '#F3DFC1';
export const BAKE_COLOR_GOLDEN = '#C68243';
export const BAKE_COLOR_DARK = '#6B3A1E';

const _rawColor = new THREE.Color(BAKE_COLOR_RAW);
const _goldenColor = new THREE.Color(BAKE_COLOR_GOLDEN);
const _darkColor = new THREE.Color(BAKE_COLOR_DARK);
const _tempColor = new THREE.Color();

/**
 * Smoothly interpolates cookie dough color from raw (#F3DFC1) -> golden (#C68243) -> dark (#6B3A1E).
 */
export function getBakedCookieColor(bakeLevel: number, target = new THREE.Color()): THREE.Color {
  const clamped = Math.max(0, Math.min(100, bakeLevel));
  if (clamped <= 50) {
    const t = clamped / 50;
    return target.copy(_rawColor).lerp(_goldenColor, t);
  }
  const t = (clamped - 50) / 50;
  return target.copy(_goldenColor).lerp(_darkColor, t);
}

export function getBakedCookieHex(bakeLevel: number): string {
  getBakedCookieColor(bakeLevel, _tempColor);
  return `#${_tempColor.getHexString().toUpperCase()}`;
}

export function getBakeStageLabel(bakeLevel: number): string {
  if (bakeLevel < 15) return '生麵團 · 柔軟淡米';
  if (bakeLevel < 38) return '微溫定型 · 淺奶黃';
  if (bakeLevel <= 65) return '金黃酥脆 · 剛剛好';
  if (bakeLevel <= 84) return '焦糖厚香 · 濃郁微脆';
  return '深焙微焦 · 濃厚炭香';
}
