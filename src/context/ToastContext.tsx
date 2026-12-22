import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Info,
  AlertTriangle,
  AlertCircle,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n';

export type ToastVariant = 'success' | 'info' | 'warning' | 'error';

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastRecord {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  durationMs: number;
}

interface ToastContextValue {
  toastsEnabled: boolean;
  setToastsEnabled: (enabled: boolean) => void;
  showToast: (input: ToastInput) => void;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
  toast: {
    show: (input: ToastInput) => void;
    success: (title: string, description?: string, durationMs?: number) => void;
    info: (title: string, description?: string, durationMs?: number) => void;
    warning: (title: string, description?: string, durationMs?: number) => void;
    error: (title: string, description?: string, durationMs?: number) => void;
  };
}

export const TOASTS_STORAGE_KEY = 'octoheft-toasts-enabled';
const DEFAULT_TOAST_DURATION_MS = 3500;
const MAX_VISIBLE_TOASTS = 4;

function readInitialToastsEnabled(): boolean {
  try {
    const raw = window.localStorage.getItem(TOASTS_STORAGE_KEY);
    if (raw === 'false' || raw === '0') return false;
    return true;
  } catch {
    return true;
  }
}

const ToastContext = createContext<ToastContextValue | null>(null);

const ToastItem: React.FC<{
  item: ToastRecord;
  onDismiss: (id: string) => void;
}> = ({ item, onDismiss }) => {
  const { t } = useI18n();
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef<number>(item.durationMs);
  const startedAtRef = useRef<number>(Date.now());
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (paused) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
      return;
    }

    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      onDismiss(item.id);
    }, Math.max(50, remainingRef.current));

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [paused, item.id, onDismiss]);

  const variantMeta = useMemo(() => {
    switch (item.variant) {
      case 'success':
        return {
          icon: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />,
          barBackground: 'linear-gradient(90deg, #059669 0%, #34d399 100%)',
          stripeBackground: '#10b981',
          stripeGlow: '0 0 10px rgba(16, 185, 129, 0.68)',
        };
      case 'warning':
        return {
          icon: <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />,
          barBackground: 'linear-gradient(90deg, #d97706 0%, #fbbf24 100%)',
          stripeBackground: '#f59e0b',
          stripeGlow: '0 0 10px rgba(245, 158, 11, 0.65)',
        };
      case 'error':
        return {
          icon: <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" aria-hidden="true" />,
          barBackground: 'linear-gradient(90deg, #e11d48 0%, #fb7185 100%)',
          stripeBackground: '#f43f5e',
          stripeGlow: '0 0 10px rgba(244, 63, 94, 0.7)',
        };
      default:
        return {
          icon: <Info className="h-4 w-4 octoheft-accent-primary shrink-0" aria-hidden="true" />,
          barBackground: 'var(--accent-gradient)',
          stripeBackground: 'var(--accent-gradient)',
          stripeGlow: '0 0 10px rgba(var(--accent-rgb), 0.72)',
        };
    }
  }, [item.variant]);

  return (
    <div
      role={item.variant === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="octoheft-toast-enter octoheft-toast-card pointer-events-auto relative w-[328px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border text-slate-900 dark:text-slate-100"
    >
      {/* Luminous 3px start-edge accent stripe */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 start-0 w-[3px]"
        style={{
          background: variantMeta.stripeBackground,
          boxShadow: variantMeta.stripeGlow,
        }}
      />

      <div className="flex items-start gap-2.5 ps-4 pe-3 py-2.5">
        <div className="mt-0.5">{variantMeta.icon}</div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold leading-snug tracking-[-0.01em] text-slate-900 dark:text-slate-100 break-words">
            {item.title}
          </div>
          {item.description && (
            <div
              className="mt-0.5 text-[11px] font-sans text-slate-500 dark:text-slate-300/85 truncate"
              title={item.description}
              dir="auto"
            >
              {item.description}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => onDismiss(item.id)}
          aria-label={t('toast.dismiss')}
          title={t('toast.dismiss')}
          className="rounded-md p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition-colors duration-150 shrink-0"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* 2px GPU-accelerated auto-dismiss countdown bar (pauses smoothly on hover) */}
      <div className="h-[2px] w-full bg-slate-900/[0.06] dark:bg-white/[0.06] overflow-hidden">
        <div
          className="octoheft-toast-progress h-full w-full origin-left rtl:origin-right"
          style={{
            background: variantMeta.barBackground,
            animationDuration: `${item.durationMs}ms`,
            animationPlayState: paused ? 'paused' : 'running',
          }}
        />
      </div>
    </div>
  );
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toastsEnabled, setToastsEnabledState] = useState<boolean>(readInitialToastsEnabled);
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const enabledRef = useRef<boolean>(toastsEnabled);
  const seqRef = useRef<number>(0);

  useEffect(() => {
    enabledRef.current = toastsEnabled;
  }, [toastsEnabled]);

  const setToastsEnabled = useCallback((enabled: boolean) => {
    setToastsEnabledState(enabled);
    enabledRef.current = enabled;
    try {
      window.localStorage.setItem(TOASTS_STORAGE_KEY, enabled ? 'true' : 'false');
    } catch {
      // Ignore storage quota / privacy errors
    }
    if (!enabled) {
      setToasts([]);
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearToasts = useCallback(() => {
    setToasts([]);
  }, []);

  const showToast = useCallback((input: ToastInput) => {
    if (!enabledRef.current) return;
    seqRef.current += 1;
    const id = `toast-${Date.now()}-${seqRef.current}`;
    const record: ToastRecord = {
      id,
      title: input.title,
      description: input.description,
      variant: input.variant ?? 'info',
      durationMs: input.durationMs ?? DEFAULT_TOAST_DURATION_MS,
    };
    setToasts((prev) => [...prev, record].slice(-MAX_VISIBLE_TOASTS));
  }, []);

  const toast = useMemo(
    () => ({
      show: showToast,
      success: (title: string, description?: string, durationMs?: number) =>
        showToast({ title, description, variant: 'success', durationMs }),
      info: (title: string, description?: string, durationMs?: number) =>
        showToast({ title, description, variant: 'info', durationMs }),
      warning: (title: string, description?: string, durationMs?: number) =>
        showToast({ title, description, variant: 'warning', durationMs }),
      error: (title: string, description?: string, durationMs?: number) =>
        showToast({ title, description, variant: 'error', durationMs }),
    }),
    [showToast]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      toastsEnabled,
      setToastsEnabled,
      showToast,
      dismissToast,
      clearToasts,
      toast,
    }),
    [toastsEnabled, setToastsEnabled, showToast, dismissToast, clearToasts, toast]
  );

  const portalRoot = typeof document !== 'undefined' ? document.body : null;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {portalRoot &&
        toastsEnabled &&
        toasts.length > 0 &&
        createPortal(
          <div
            aria-live="polite"
            aria-relevant="additions removals"
            className="pointer-events-none fixed bottom-4 right-4 z-[70] flex flex-col-reverse items-end gap-2.5"
          >
            {toasts.map((item) => (
              <ToastItem key={item.id} item={item} onDismiss={dismissToast} />
            ))}
          </div>,
          portalRoot
        )}
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
