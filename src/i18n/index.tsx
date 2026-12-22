import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import en from './en.json';
import fr from './fr.json';
import es from './es.json';
import de from './de.json';
import ar from './ar.json';
import ru from './ru.json';
import zh from './zh.json';
import type { AppSettings } from '../types';

export type LanguageCode = 'en' | 'fr' | 'es' | 'de' | 'ar' | 'ru' | 'zh';
export type TranslationKey = keyof typeof en;

export interface LanguageOption {
  code: LanguageCode;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', dir: 'ltr' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', dir: 'ltr' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', dir: 'ltr' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', dir: 'ltr' },
  { code: 'zh', nativeName: '简体中文', englishName: 'Simplified Chinese', dir: 'ltr' },
];

const TRANSLATIONS: Record<LanguageCode, Record<TranslationKey, string>> = {
  en,
  fr,
  es,
  de,
  ar,
  ru,
  zh,
};

export function normalizeLanguageCode(raw?: string | null): LanguageCode {
  if (!raw) return 'en';
  const primary = raw.trim().toLowerCase().split(/[-_]/)[0];
  switch (primary) {
    case 'fr':
    case 'es':
    case 'de':
    case 'ar':
    case 'ru':
    case 'zh':
      return primary;
    default:
      return 'en';
  }
}

export function getLanguageDirection(code: LanguageCode): 'ltr' | 'rtl' {
  return code === 'ar' ? 'rtl' : 'ltr';
}

interface I18nContextValue {
  language: LanguageCode;
  dir: 'ltr' | 'rtl';
  setLanguage: (code: LanguageCode) => Promise<void>;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const LANGUAGE_STORAGE_KEY = 'octoheft-language';
const VALID_LANGUAGE_CODES: ReadonlySet<string> = new Set([
  'en',
  'fr',
  'es',
  'de',
  'ar',
  'ru',
  'zh',
]);

function readStoredLanguage(): LanguageCode | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (!raw) return null;
    const trimmed = raw.trim().toLowerCase();
    return VALID_LANGUAGE_CODES.has(trimmed) ? (trimmed as LanguageCode) : null;
  } catch {
    return null;
  }
}

function writeStoredLanguage(code: LanguageCode): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const stored = readStoredLanguage();
    if (stored) return stored;
    return normalizeLanguageCode(typeof navigator !== 'undefined' ? navigator.language : 'en');
  });

  const dir = getLanguageDirection(language);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = dir;
  }, [language, dir]);

  useEffect(() => {
    let active = true;
    let unlistenSettings: (() => void) | null = null;

    const initLanguage = async () => {
      const storedManualLang = readStoredLanguage();
      if (storedManualLang) {
        // User already has a saved language in localStorage — never overwrite it.
        if (active) {
          setLanguageState(storedManualLang);
        }
        return;
      }

      // First launch (no localStorage preference yet): check NSIS install_lang.txt first
      try {
        const installerLang = await invoke<string | null>('get_installer_language');
        const cleaned = installerLang?.trim().toLowerCase() ?? '';
        if (active && VALID_LANGUAGE_CODES.has(cleaned)) {
          const code = cleaned as LanguageCode;
          setLanguageState(code);
          writeStoredLanguage(code);
          invoke<AppSettings>('set_app_language', { language: code }).catch(() => {});
          return;
        }
      } catch {
        // Silently ignore in non-Tauri / dev environments
      }

      // Fallback when no installer language file exists (e.g. tauri dev or portable mode)
      try {
        const settings = await invoke<AppSettings>('get_app_settings');
        if (active && settings?.language) {
          const code = normalizeLanguageCode(settings.language);
          setLanguageState(code);
          writeStoredLanguage(code);
          return;
        }
      } catch {
        // Fallback to OS locale
      }

      try {
        const loc = await invoke<string>('detect_system_locale');
        if (active && loc) {
          const code = normalizeLanguageCode(loc);
          setLanguageState(code);
          writeStoredLanguage(code);
        }
      } catch {
        // Keep navigator.language fallback
      }
    };

    initLanguage();

    listen<AppSettings>('settings-updated', (event) => {
      if (active && event.payload?.language) {
        const normalized = normalizeLanguageCode(event.payload.language);
        setLanguageState(normalized);
        writeStoredLanguage(normalized);
      }
    })
      .then((unlisten) => {
        unlistenSettings = unlisten;
      })
      .catch(() => {});

    return () => {
      active = false;
      if (unlistenSettings) unlistenSettings();
    };
  }, []);

  const setLanguage = useCallback(async (next: LanguageCode) => {
    const normalized = normalizeLanguageCode(next);
    setLanguageState(normalized);
    writeStoredLanguage(normalized);
    try {
      await invoke<AppSettings>('set_app_language', {
        language: normalized,
      });
    } catch (err) {
      console.error('Failed to persist language setting:', err);
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>): string => {
      const dict = TRANSLATIONS[language] || TRANSLATIONS.en;
      let text = dict[key] ?? TRANSLATIONS.en[key] ?? String(key);
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          text = text.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
        }
      }
      return text;
    },
    [language]
  );

  return (
    <I18nContext.Provider value={{ language, dir, setLanguage, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}
