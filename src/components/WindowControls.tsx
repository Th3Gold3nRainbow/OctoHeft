import React, { useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { useI18n } from '../i18n';

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function getSafeWindow() {
  if (!isTauriRuntime()) return null;
  try {
    return getCurrentWindow();
  } catch {
    return null;
  }
}

export function useWindowMaximized(): boolean {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const appWindow = getSafeWindow();
    if (!appWindow) return;

    let active = true;
    let unlisten: (() => void) | null = null;

    const syncMaximized = () => {
      appWindow
        .isMaximized()
        .then((maximized) => {
          if (active) {
            setIsMaximized(Boolean(maximized));
          }
        })
        .catch(() => {});
    };

    syncMaximized();

    appWindow
      .onResized(() => {
        syncMaximized();
      })
      .then((fn) => {
        if (!active) {
          fn();
        } else {
          unlisten = fn;
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      if (unlisten) {
        unlisten();
      }
    };
  }, []);

  return isMaximized;
}

interface WindowControlsProps {
  isMaximized?: boolean;
}

export const WindowControls: React.FC<WindowControlsProps> = ({ isMaximized = false }) => {
  const { t } = useI18n();

  const handleMinimize = () => {
    const appWindow = getSafeWindow();
    appWindow?.minimize().catch(console.error);
  };

  const handleToggleMaximize = () => {
    const appWindow = getSafeWindow();
    appWindow?.toggleMaximize().catch(console.error);
  };

  const handleClose = () => {
    const appWindow = getSafeWindow();
    // Always call close() (never destroy()) so CloseRequested -> System Tray keeps working
    appWindow?.close().catch(console.error);
  };

  const maximizeLabel = isMaximized
    ? t('windowControls.restore')
    : t('windowControls.maximize');

  return (
    <div className="inline-flex items-center shrink-0">
      <span
        aria-hidden="true"
        className="h-4 w-px bg-slate-300/80 dark:bg-white/10 mx-1 shrink-0 pointer-events-none"
      />
      <div className="inline-flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={handleMinimize}
          title={t('windowControls.minimize')}
          aria-label={t('windowControls.minimize')}
          className="octoheft-toolbar-btn inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors focus-visible:relative focus-visible:z-10"
        >
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            fill="none"
            aria-hidden="true"
          >
            <path d="M1 5h8" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
          </svg>
        </button>

        <button
          type="button"
          onClick={handleToggleMaximize}
          title={maximizeLabel}
          aria-label={maximizeLabel}
          className="octoheft-toolbar-btn inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors focus-visible:relative focus-visible:z-10"
        >
          {isMaximized ? (
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M3 3V1.75A.75.75 0 0 1 3.75 1h4.5a.75.75 0 0 1 .75.75v4.5a.75.75 0 0 1-.75.75H7"
                stroke="currentColor"
                strokeWidth="1.05"
              />
              <rect
                x="1.25"
                y="3"
                width="5.75"
                height="5.75"
                rx="0.75"
                stroke="currentColor"
                strokeWidth="1.05"
              />
            </svg>
          ) : (
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="1.5"
                y="1.5"
                width="7"
                height="7"
                rx="0.75"
                stroke="currentColor"
                strokeWidth="1.05"
              />
            </svg>
          )}
        </button>

        <button
          type="button"
          onClick={handleClose}
          title={t('windowControls.close')}
          aria-label={t('windowControls.close')}
          className="octoheft-toolbar-btn inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-[#e81123] hover:text-white active:bg-[#c50f1f] transition-colors focus-visible:relative focus-visible:z-10"
        >
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M1.5 1.5l7 7M8.5 1.5l-7 7"
              stroke="currentColor"
              strokeWidth="1.15"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
};
