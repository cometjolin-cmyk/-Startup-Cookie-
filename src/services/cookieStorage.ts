import type { CookieShapeId } from '../types/cookie';

export interface CookieCardRecord {
  code: string;
  shape: CookieShapeId;
  bakeProgress: number;
  colorTextureDataUrl: string;
  bumpTextureDataUrl: string;
  roughnessTextureDataUrl?: string;
  to: string;
  from: string;
  message: string;
  createdAt: string;
}

const STORAGE_PREFIX = 'christmas_cookie_studio_card_v1:';
const CODE_PREFIXES = [
  'SNOW',
  'BELL',
  'STAR',
  'TREE',
  'NOEL',
  'GIFT',
  'WARM',
  'PINE',
  'MINT',
  'XMAS',
] as const;

export function normalizeCookieCode(raw: string): string {
  return raw.trim().toUpperCase();
}

function getStorageKey(normalizedCode: string): string {
  return `${STORAGE_PREFIX}${normalizedCode}`;
}

export function generateReadableCookieCode(): string {
  for (let attempt = 0; attempt < 24; attempt++) {
    const prefix =
      CODE_PREFIXES[Math.floor(Math.random() * CODE_PREFIXES.length)];
    const digits = String(1000 + Math.floor(Math.random() * 9000));
    const candidate = `${prefix}-${digits}`;

    try {
      if (
        typeof window === 'undefined' ||
        !window.localStorage.getItem(getStorageKey(candidate))
      ) {
        return candidate;
      }
    } catch {
      return candidate;
    }
  }

  return `SNOW-${String(1000 + Math.floor(Math.random() * 9000))}`;
}

/**
 * Retrieves a sealed cookie gift box record by its exclusive code.
 *
 * Future Firebase Firestore integration guide:
 * 1. Initialize Firebase app & Firestore `db` in `src/services/firebase.ts`.
 * 2. Replace the `localStorage` lookup below with:
 *    const snap = await getDoc(doc(db, 'cookie_cards', normalized));
 *    return snap.exists() ? (snap.data() as CookieCardRecord) : null;
 */
export async function getCookieCardByCode(
  rawCode: string,
): Promise<CookieCardRecord | null> {
  const normalized = normalizeCookieCode(rawCode);
  if (!normalized || typeof window === 'undefined') {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(getStorageKey(normalized));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CookieCardRecord;
    if (!parsed || !parsed.code || !parsed.shape) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Seals and persists a 3D decorated cookie + greeting letter record under its code.
 *
 * Future Firebase Firestore integration guide:
 * 1. Optionally upload `colorTextureDataUrl` & `bumpTextureDataUrl` to Firebase Storage
 *    or store the compact 512x512 JPEG DataURLs directly in the Firestore document.
 * 2. Replace the `localStorage` write below with:
 *    await setDoc(doc(db, 'cookie_cards', normalized), { ...record, code: normalized });
 */
export async function saveCookieCard(record: CookieCardRecord): Promise<void> {
  const normalized = normalizeCookieCode(record.code);
  if (!normalized) {
    throw new Error('請先提供有效的專屬代碼');
  }
  if (typeof window === 'undefined') {
    return;
  }

  const normalizedRecord: CookieCardRecord = {
    ...record,
    code: normalized,
  };
  const serialized = JSON.stringify(normalizedRecord);

  try {
    window.localStorage.setItem(getStorageKey(normalized), serialized);
  } catch (err) {
    // Handle QuotaExceededError gracefully by evicting the oldest cookie card if needed
    const isQuotaError =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    if (isQuotaError) {
      const oldestKey = findOldestSavedKey(normalized);
      if (oldestKey) {
        window.localStorage.removeItem(oldestKey);
        window.localStorage.setItem(getStorageKey(normalized), serialized);
        return;
      }
    }
    throw new Error('瀏覽器儲存空間已滿，無法封存餅乾禮盒');
  }
}

export function listSavedCookieCodes(): string[] {
  if (typeof window === 'undefined') return [];
  const entries: Array<{ code: string; createdAt: string }> = [];

  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(STORAGE_PREFIX)) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as Partial<CookieCardRecord>;
        if (parsed.code) {
          entries.push({
            code: parsed.code,
            createdAt: parsed.createdAt ?? '',
          });
        }
      } catch {
        // Ignore malformed entry
      }
    }
  } catch {
    return [];
  }

  entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return entries.map((item) => item.code);
}

function findOldestSavedKey(excludeCode: string): string | null {
  let oldestKey: string | null = null;
  let oldestDate = '\uffff';

  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key || !key.startsWith(STORAGE_PREFIX)) continue;
    const code = key.slice(STORAGE_PREFIX.length);
    if (code === excludeCode) continue;
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Partial<CookieCardRecord>;
      const created = parsed.createdAt ?? '';
      if (created < oldestDate) {
        oldestDate = created;
        oldestKey = key;
      }
    } catch {
      return key;
    }
  }

  return oldestKey;
}
