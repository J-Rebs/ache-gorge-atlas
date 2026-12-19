import type { ColorMode, ThemeFamily, ThemeKey } from './types.ts';

const THEME_FAMILY_KEY = 'ache-theme-family';
const COLOR_SCHEME_KEY = 'color-scheme';
const LEGACY_THEME_KEY = 'ache-theme';

export interface ThemeState {
  family: ThemeFamily;
  mode: ColorMode;
  override: ColorMode | null;
  key: ThemeKey;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeHttpUrl(raw: string): string {
  try {
    const parsed = new URL(raw, window.location.href);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? raw : '#';
  } catch {
    return '#';
  }
}

export function getSystemColorMode(): ColorMode {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function safeGetStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function safeRemoveStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function readThemeState(): ThemeState {
  const storedFamily = safeGetStorage(THEME_FAMILY_KEY);
  const storedOverride = safeGetStorage(COLOR_SCHEME_KEY);

  let family: ThemeFamily | null =
    storedFamily === 'azulejo' || storedFamily === 'verde' ? storedFamily : null;
  let override: ColorMode | null =
    storedOverride === 'dark' || storedOverride === 'light' ? storedOverride : null;

  if (!family || !override) {
    const legacy = safeGetStorage(LEGACY_THEME_KEY);
    if (legacy) {
      const [legacyFamily, legacyMode] = legacy.split('-');
      if (!family && (legacyFamily === 'azulejo' || legacyFamily === 'verde')) {
        family = legacyFamily;
      }
      if (!override && (legacyMode === 'dark' || legacyMode === 'light')) {
        override = legacyMode;
      }
    }
  }

  const resolvedFamily: ThemeFamily = family ?? 'verde';
  const mode: ColorMode = override ?? getSystemColorMode();
  return {
    family: resolvedFamily,
    mode,
    override,
    key: `${resolvedFamily}-${mode}`,
  };
}

export function applyThemeState(
  family: ThemeFamily,
  override: ColorMode | null,
  persist = true,
): ThemeKey {
  const effectiveMode: ColorMode = override ?? getSystemColorMode();
  const key: ThemeKey = `${family}-${effectiveMode}`;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = override ?? 'light dark';
  }
  document.documentElement.setAttribute('data-theme', key);

  if (persist) {
    safeSetStorage(THEME_FAMILY_KEY, family);
    if (override !== null) {
      safeSetStorage(COLOR_SCHEME_KEY, override);
    } else {
      safeRemoveStorage(COLOR_SCHEME_KEY);
    }
    safeRemoveStorage(LEGACY_THEME_KEY);
  }

  return key;
}

export function toggleColorMode(
  family: ThemeFamily,
  currentEffectiveMode: ColorMode,
): { mode: ColorMode; override: ColorMode | null; key: ThemeKey } {
  const target: ColorMode = currentEffectiveMode === 'light' ? 'dark' : 'light';
  const override: ColorMode | null = target !== getSystemColorMode() ? target : null;
  const key = applyThemeState(family, override, true);
  return { mode: target, override, key };
}

export function subscribeThemeChanges(onChange: (next: ThemeState) => void): () => void {
  const mql = window.matchMedia('(prefers-color-scheme: dark)');

  const handleMediaChange = () => {
    const current = readThemeState();
    if (current.override === null) {
      applyThemeState(current.family, null, false);
      onChange(current);
    }
  };

  const handleStorageChange = (e: StorageEvent) => {
    if (
      e.key === null ||
      e.key === COLOR_SCHEME_KEY ||
      e.key === THEME_FAMILY_KEY ||
      e.key === LEGACY_THEME_KEY
    ) {
      const next = readThemeState();
      applyThemeState(next.family, next.override, false);
      onChange(next);
    }
  };

  mql.addEventListener('change', handleMediaChange);
  window.addEventListener('storage', handleStorageChange);

  return () => {
    mql.removeEventListener('change', handleMediaChange);
    window.removeEventListener('storage', handleStorageChange);
  };
}
