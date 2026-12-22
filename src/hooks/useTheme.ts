import { useState, useEffect, useCallback, useRef } from 'react';
import type { TranslationKey } from '../i18n';

export type ThemeMode = 'light' | 'dark';
export type AccentColor =
  | 'crimson-blue'
  | 'octo-blue'
  | 'electric-cyan'
  | 'violet'
  | 'emerald'
  | 'coral';
export type SurfaceTheme = 'midnight' | 'graphite' | 'oled';

export interface AccentPreset {
  id: AccentColor;
  light: string;
  dark: string;
  gradient?: string;
  labelKey: TranslationKey;
}

export interface SurfacePreset {
  id: SurfaceTheme;
  labelKey: TranslationKey;
  descKey: TranslationKey;
  canvas: string;
  card: string;
  subcard: string;
  border: string;
}

export const THEME_STORAGE_KEY = 'octoheft_theme';
export const ACCENT_STORAGE_KEY = 'octoheft_accent';
export const SURFACE_STORAGE_KEY = 'octoheft-surface-theme';
const THEME_CHANGE_EVENT = 'octoheft-theme-change';
const ACCENT_CHANGE_EVENT = 'octoheft-accent-change';
const SURFACE_CHANGE_EVENT = 'octoheft-surface-change';
const THEME_CYCLE_ORDER: readonly ThemeMode[] = ['light', 'dark'];
const DEFAULT_ACCENT: AccentColor = 'crimson-blue';
const DEFAULT_SURFACE: SurfaceTheme = 'oled';

export const ACCENT_PRESETS: readonly AccentPreset[] = [
  {
    id: 'crimson-blue',
    light: '#e11d48',
    dark: '#3b82f6',
    gradient: 'linear-gradient(120deg, #F43F5E 0%, #7C3AED 50%, #2563EB 100%)',
    labelKey: 'settings.accent.crimsonBlue',
  },
  { id: 'octo-blue', light: '#2563eb', dark: '#3b82f6', labelKey: 'settings.accent.octoBlue' },
  { id: 'electric-cyan', light: '#0891b2', dark: '#22d3ee', labelKey: 'settings.accent.electricCyan' },
  { id: 'violet', light: '#7c3aed', dark: '#a78bfa', labelKey: 'settings.accent.violet' },
  { id: 'emerald', light: '#059669', dark: '#34d399', labelKey: 'settings.accent.emerald' },
  { id: 'coral', light: '#e11d48', dark: '#fb7185', labelKey: 'settings.accent.coral' },
];

export const SURFACE_PRESETS: readonly SurfacePreset[] = [
  {
    id: 'midnight',
    labelKey: 'settings.surface.midnight',
    descKey: 'settings.surface.midnightDesc',
    canvas: '#141416',
    card: '#202024',
    subcard: '#1b1b1f',
    border: '#2e2e34',
  },
  {
    id: 'graphite',
    labelKey: 'settings.surface.graphite',
    descKey: 'settings.surface.graphiteDesc',
    canvas: '#111214',
    card: '#18191c',
    subcard: '#202226',
    border: '#2c2f36',
  },
  {
    id: 'oled',
    labelKey: 'settings.surface.oled',
    descKey: 'settings.surface.oledDesc',
    canvas: '#000000',
    card: '#0C0D12',
    subcard: '#12141C',
    border: 'rgba(255, 255, 255, 0.12)',
  },
];

function isValidThemeMode(value: string | null): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

function isValidAccentColor(value: string | null): value is AccentColor {
  return (
    value === 'crimson-blue' ||
    value === 'octo-blue' ||
    value === 'electric-cyan' ||
    value === 'violet' ||
    value === 'emerald' ||
    value === 'coral'
  );
}

function isValidSurfaceTheme(value: string | null): value is SurfaceTheme {
  return value === 'midnight' || value === 'graphite' || value === 'oled';
}

function readStoredTheme(): ThemeMode | null {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'neon') {
      // Seamlessly migrate legacy neon theme to obsidian dark
      window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
      return 'dark';
    }
    return isValidThemeMode(raw) ? raw : null;
  } catch {
    return null;
  }
}

function readStoredAccent(): AccentColor {
  try {
    const raw = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    return isValidAccentColor(raw) ? raw : DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}

function readStoredSurface(): SurfaceTheme {
  try {
    const raw = window.localStorage.getItem(SURFACE_STORAGE_KEY);
    return isValidSurfaceTheme(raw) ? raw : DEFAULT_SURFACE;
  } catch {
    return DEFAULT_SURFACE;
  }
}

function getSystemTheme(): 'light' | 'dark' {
  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

let themeTransitionTimer: number | null = null;

function triggerSmoothThemeTransition(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  const root = document.documentElement;
  root.classList.add('theme-transitioning');
  if (themeTransitionTimer !== null) {
    window.clearTimeout(themeTransitionTimer);
  }
  themeTransitionTimer = window.setTimeout(() => {
    root.classList.remove('theme-transitioning');
    themeTransitionTimer = null;
  }, 250);
}

export function applyThemeToDocument(mode: ThemeMode, hasExplicitOverride = true): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  root.classList.remove('neon');
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  root.style.colorScheme = mode;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = !hasExplicitOverride ? 'light dark' : mode;
  }
}

export function applyAccentToDocument(accent: AccentColor): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-accent', accent);
}

export function applySurfaceToDocument(surface: SurfaceTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-surface', surface);
  if (root.classList.contains('dark')) {
    root.style.backgroundColor =
      surface === 'oled' ? '#000000' : surface === 'graphite' ? '#111214' : '#141416';
  }
}

export function useTheme() {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const stored = readStoredTheme();
    return stored ?? getSystemTheme();
  });

  const [accent, setAccentState] = useState<AccentColor>(() => readStoredAccent());
  const [surface, setSurfaceState] = useState<SurfaceTheme>(() => readStoredSurface());

  const themeRef = useRef<ThemeMode>(theme);
  themeRef.current = theme;

  const accentRef = useRef<AccentColor>(accent);
  accentRef.current = accent;

  const surfaceRef = useRef<SurfaceTheme>(surface);
  surfaceRef.current = surface;

  useEffect(() => {
    const hasOverride = readStoredTheme() !== null;
    applyThemeToDocument(theme, hasOverride);
    if (theme === 'dark') {
      applySurfaceToDocument(surfaceRef.current);
    } else if (typeof document !== 'undefined') {
      document.documentElement.style.backgroundColor = '#f8fafc';
    }
  }, [theme]);

  useEffect(() => {
    applyAccentToDocument(accent);
  }, [accent]);

  useEffect(() => {
    applySurfaceToDocument(surface);
  }, [surface]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) {
        const val = e.newValue === 'neon' ? 'dark' : e.newValue;
        const next = isValidThemeMode(val) ? val : getSystemTheme();
        themeRef.current = next;
        setThemeState(next);
      } else if (e.key === ACCENT_STORAGE_KEY) {
        const next = isValidAccentColor(e.newValue) ? e.newValue : DEFAULT_ACCENT;
        accentRef.current = next;
        setAccentState(next);
      } else if (e.key === SURFACE_STORAGE_KEY) {
        const next = isValidSurfaceTheme(e.newValue) ? e.newValue : DEFAULT_SURFACE;
        surfaceRef.current = next;
        setSurfaceState(next);
      }
    };

    const mql =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    const handleMediaChange = (e: MediaQueryListEvent) => {
      if (readStoredTheme() === null) {
        const next: ThemeMode = e.matches ? 'dark' : 'light';
        themeRef.current = next;
        setThemeState(next);
      }
    };

    const handleThemeSync = (e: Event) => {
      const next = (e as CustomEvent<ThemeMode>).detail;
      if (isValidThemeMode(next) && themeRef.current !== next) {
        themeRef.current = next;
        setThemeState(next);
      }
    };

    const handleAccentSync = (e: Event) => {
      const next = (e as CustomEvent<AccentColor>).detail;
      if (isValidAccentColor(next) && accentRef.current !== next) {
        accentRef.current = next;
        setAccentState(next);
      }
    };

    const handleSurfaceSync = (e: Event) => {
      const next = (e as CustomEvent<SurfaceTheme>).detail;
      if (isValidSurfaceTheme(next) && surfaceRef.current !== next) {
        surfaceRef.current = next;
        setSurfaceState(next);
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(THEME_CHANGE_EVENT, handleThemeSync);
    window.addEventListener(ACCENT_CHANGE_EVENT, handleAccentSync);
    window.addEventListener(SURFACE_CHANGE_EVENT, handleSurfaceSync);
    mql?.addEventListener('change', handleMediaChange);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(THEME_CHANGE_EVENT, handleThemeSync);
      window.removeEventListener(ACCENT_CHANGE_EVENT, handleAccentSync);
      window.removeEventListener(SURFACE_CHANGE_EVENT, handleSurfaceSync);
      mql?.removeEventListener('change', handleMediaChange);
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    triggerSmoothThemeTransition();
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore persistence errors (e.g. restricted storage) while still applying theme in memory
    }
    themeRef.current = next;
    applyThemeToDocument(next, true);
    setThemeState(next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_CHANGE_EVENT, { detail: next }));
    }
  }, []);

  const cycleTheme = useCallback(() => {
    const idx = THEME_CYCLE_ORDER.indexOf(themeRef.current);
    const next = THEME_CYCLE_ORDER[(idx + 1) % THEME_CYCLE_ORDER.length];
    setTheme(next);
  }, [setTheme]);

  const setAccent = useCallback((next: AccentColor) => {
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, next);
    } catch {
      // Ignore persistence errors while still applying accent in memory
    }
    accentRef.current = next;
    applyAccentToDocument(next);
    setAccentState(next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent<AccentColor>(ACCENT_CHANGE_EVENT, { detail: next }));
    }
  }, []);

  const setSurface = useCallback((next: SurfaceTheme) => {
    triggerSmoothThemeTransition();
    try {
      window.localStorage.setItem(SURFACE_STORAGE_KEY, next);
    } catch {
      // Ignore persistence errors
    }
    surfaceRef.current = next;
    applySurfaceToDocument(next);
    setSurfaceState(next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent<SurfaceTheme>(SURFACE_CHANGE_EVENT, { detail: next }));
    }
  }, []);

  return {
    theme,
    setTheme,
    cycleTheme,
    accent,
    setAccent,
    surface,
    setSurface,
  };
}
