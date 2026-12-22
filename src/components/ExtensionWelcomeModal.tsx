import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  X,
  Puzzle,
  ExternalLink,
  Sparkles,
  Zap,
  Link2,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Palette,
  Play,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { handleSpotlightMove } from '../utils/spotlight';

export const V3_PROMO_VIDEO_URL =
  'https://th3gold3nrainbow.github.io/OctoHeft/assets/octov3.mp4';

export const EXTENSION_WELCOME_STORAGE_KEY = 'octoheft_v3_welcome_seen';
export const WELCOME_SEEN_VERSION = '3.0.0';

export const CHROME_WEB_STORE_URL =
  'https://chromewebstore.google.com/detail/aibolmgfkghipkcfafhloliegldllgop';

interface ExtensionWelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function markExtensionWelcomeSeen(): void {
  try {
    window.localStorage.setItem(EXTENSION_WELCOME_STORAGE_KEY, WELCOME_SEEN_VERSION);
  } catch {
    // Ignore restricted storage errors
  }
}

export function hasSeenExtensionWelcome(): boolean {
  try {
    return window.localStorage.getItem(EXTENSION_WELCOME_STORAGE_KEY) === WELCOME_SEEN_VERSION;
  } catch {
    return true;
  }
}

function getPrefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export const ExtensionWelcomeModal: React.FC<ExtensionWelcomeModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useI18n();
  const [step, setStep] = useState<1 | 2>(1);
  const [isClosing, setIsClosing] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const prefersReducedMotion = useMemo(() => getPrefersReducedMotion(), []);

  const stopVideoPlayback = useCallback(() => {
    const vid = videoRef.current;
    if (vid) {
      try {
        vid.pause();
      } catch {
        // Ignore media pause errors
      }
    }
  }, []);

  const dismiss = useCallback(() => {
    stopVideoPlayback();
    markExtensionWelcomeSeen();
    if (isClosing) return;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setIsClosing(false);
      onClose();
    }, 160);
  }, [isClosing, onClose, stopVideoPlayback]);

  const goToStep = useCallback(
    (nextStep: 1 | 2) => {
      if (nextStep === 2) {
        stopVideoPlayback();
      }
      setStep(nextStep);
    },
    [stopVideoPlayback]
  );

  const handleInstall = useCallback(async () => {
    markExtensionWelcomeSeen();
    try {
      await invoke('open_file', { path: CHROME_WEB_STORE_URL });
    } catch {
      window.open(CHROME_WEB_STORE_URL, '_blank', 'noopener,noreferrer');
    }
    dismiss();
  }, [dismiss]);

  // Reset step & media loading flags whenever modal opens cleanly
  useEffect(() => {
    if (!isOpen) {
      stopVideoPlayback();
      setIsClosing(false);
      return;
    }
    setStep(1);
    setVideoReady(false);
    setVideoFailed(false);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, dismiss, stopVideoPlayback]);

  useEffect(() => {
    return () => {
      stopVideoPlayback();
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, [stopVideoPlayback]);

  if (!isOpen) return null;

  const benefits = [
    {
      icon: (
        <Sparkles className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400 shrink-0" aria-hidden="true" />
      ),
      text: t('extensionWelcome.benefit1'),
    },
    {
      icon: (
        <Zap className="h-3.5 w-3.5 text-violet-500 dark:text-violet-400 shrink-0" aria-hidden="true" />
      ),
      text: t('extensionWelcome.benefit2'),
    },
    {
      icon: (
        <Link2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
      ),
      text: t('extensionWelcome.benefit3'),
    },
  ];

  const offlineHighlights = [
    {
      icon: <Palette className="h-4 w-4 text-rose-500 dark:text-rose-400 shrink-0" aria-hidden="true" />,
      title: t('extensionWelcome.highlight1Title'),
      desc: t('extensionWelcome.highlight1Desc'),
    },
    {
      icon: <Zap className="h-4 w-4 text-violet-500 dark:text-violet-400 shrink-0" aria-hidden="true" />,
      title: t('extensionWelcome.highlight2Title'),
      desc: t('extensionWelcome.highlight2Desc'),
    },
    {
      icon: (
        <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
      ),
      title: t('extensionWelcome.highlight3Title'),
      desc: t('extensionWelcome.highlight3Desc'),
    },
  ];

  return (
    <div
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          dismiss();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="extension-welcome-title"
      aria-describedby="extension-welcome-desc"
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 dark:bg-black/[0.74] backdrop-blur-[8px] transition-opacity duration-150 ${
        isClosing ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div
        onMouseMove={handleSpotlightMove}
        className={`octoheft-modal-glass octoheft-spotlight-card relative w-full ${
          step === 1 ? 'max-w-[580px]' : 'max-w-[460px]'
        } rounded-[18px] overflow-hidden border border-slate-200/90 dark:border-white/[0.08] bg-white/95 dark:bg-[#08080C] shadow-2xl shadow-slate-900/20 dark:shadow-black/80 transition-[max-width,opacity,transform] duration-200 motion-reduce:transition-none ${
          isClosing ? 'opacity-0 scale-[0.96]' : 'opacity-100 scale-100'
        }`}
      >
        {/* Top Active-Accent / Crimson Blue Hairline */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full"
          style={{
            background: 'var(--accent-gradient)',
          }}
        />

        {/* Subtle Ambient OLED Crimson Blue Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-44 opacity-25 dark:opacity-100"
          style={{
            background:
              'radial-gradient(65% 85% at 22% 0%, rgba(244, 63, 94, 0.14) 0%, transparent 68%), radial-gradient(65% 85% at 78% 0%, rgba(37, 99, 235, 0.16) 0%, transparent 70%)',
          }}
        />

        {/* Top Bar: Step Indicator Pills (1 / 2 · 2 / 2) + Close Button */}
        <div className="relative z-20 flex items-center justify-between px-5 pt-4">
          <div
            role="tablist"
            aria-label={t('extensionWelcome.stepsAria')}
            className="inline-flex items-center gap-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={step === 1}
              onClick={() => goToStep(1)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-sans font-semibold tabular-nums border transition-all duration-150 ${
                step === 1
                  ? 'octoheft-accent-pill shadow-sm'
                  : 'border-slate-200/80 dark:border-white/[0.08] bg-slate-100/70 dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  step === 1 ? 'octoheft-status-dot-downloading' : 'bg-slate-400/60 dark:bg-slate-600'
                }`}
              />
              <span>1 / 2</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={step === 2}
              onClick={() => goToStep(2)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-sans font-semibold tabular-nums border transition-all duration-150 ${
                step === 2
                  ? 'octoheft-accent-pill shadow-sm'
                  : 'border-slate-200/80 dark:border-white/[0.08] bg-slate-100/70 dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  step === 2 ? 'octoheft-status-dot-downloading' : 'bg-slate-400/60 dark:bg-slate-600'
                }`}
              />
              <span>2 / 2</span>
            </button>
          </div>

          <button
            type="button"
            onClick={dismiss}
            aria-label={t('common.close')}
            className="rounded-lg p-1.5 text-slate-400 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.08] hover:text-slate-800 dark:hover:text-white transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Step 1: Discover OctoHeft v3 (Remote Streaming Video + Offline Static Fallback) */}
        {step === 1 ? (
          <div key="welcome-step-1" className="octoheft-view-enter relative z-10 px-6 pt-3 pb-5">
            <div className="flex flex-col items-center text-center">
              <span className="octoheft-accent-pill inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-sans font-bold uppercase tracking-[0.1em] border mb-2.5">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: 'var(--accent-gradient)' }}
                />
                {t('extensionWelcome.v3Badge')}
              </span>

              <h2
                id="extension-welcome-title"
                className="text-display-gradient text-[20px] sm:text-[22px] leading-snug"
              >
                {t('extensionWelcome.v3Title')}
              </h2>

              <p
                id="extension-welcome-desc"
                className="mt-1.5 text-xs font-sans text-slate-600 dark:text-slate-400 leading-relaxed max-w-[48ch]"
              >
                {t('extensionWelcome.v3Subtitle')}
              </p>
            </div>

            {/* 16:9 Streaming Video Frame OR Clean Offline Highlights Fallback */}
            <div className="mt-4">
              {!videoFailed ? (
                <div
                  className="relative w-full aspect-video rounded-xl overflow-hidden border border-slate-200/90 dark:border-white/[0.08] bg-slate-100 dark:bg-[#050508]"
                  style={{
                    boxShadow:
                      '0 12px 34px -14px rgba(var(--accent-rgb), 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
                  }}
                >
                  {!videoReady && (
                    <div
                      aria-hidden="true"
                      className="octoheft-skeleton absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5"
                    >
                      <span className="octoheft-accent-pill flex h-11 w-11 items-center justify-center rounded-full border shadow-sm">
                        <Play className="h-4 w-4 ms-0.5" />
                      </span>
                      <span className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                        {t('extensionWelcome.videoLoading')}
                      </span>
                    </div>
                  )}

                  <video
                    ref={videoRef}
                    src={V3_PROMO_VIDEO_URL}
                    muted
                    playsInline
                    controls
                    preload="metadata"
                    autoPlay={!prefersReducedMotion}
                    onLoadedData={() => setVideoReady(true)}
                    onCanPlay={() => setVideoReady(true)}
                    onError={() => {
                      setVideoFailed(true);
                      setVideoReady(false);
                    }}
                    className={`w-full h-full object-cover transition-opacity duration-300 ${
                      videoReady ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200/85 dark:border-white/[0.08] bg-slate-50/90 dark:bg-white/[0.025] p-4 space-y-2.5">
                  {offlineHighlights.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3 rounded-xl border border-slate-200/75 dark:border-white/[0.06] bg-white/90 dark:bg-black/30 p-3 text-start"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200/80 dark:border-white/[0.08] bg-slate-50 dark:bg-white/[0.04] shrink-0">
                        {item.icon}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold tracking-[-0.01em] text-slate-900 dark:text-slate-100">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {item.desc}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Step 1 Footer */}
            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={dismiss}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors"
              >
                {t('extensionWelcome.skipBtn')}
              </button>

              <button
                type="button"
                onClick={() => goToStep(2)}
                className="octoheft-btn-accent px-5 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98]"
              >
                <span>{t('extensionWelcome.nextBtn')}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          /* Step 2: Official Chrome Web Store Extension (100% Intact) */
          <div key="welcome-step-2" className="octoheft-view-enter relative z-10 px-6 pt-3 pb-5">
            {/* Icon + Official Extension Badge */}
            <div className="flex flex-col items-center text-center">
              <div className="relative mb-3.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-16 w-16 rounded-full"
                  style={{
                    background:
                      'radial-gradient(circle closest-side, rgba(124, 58, 237, 0.32) 0%, rgba(244, 63, 94, 0.16) 45%, transparent 90%)',
                  }}
                />
                <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200/90 dark:border-white/[0.12] bg-slate-50 dark:bg-[#101118] shadow-md">
                  <Puzzle className="h-5 w-5 octoheft-accent-primary" aria-hidden="true" />
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-sans font-bold uppercase tracking-[0.1em] border border-slate-200/90 dark:border-white/[0.10] bg-slate-100/80 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 mb-3">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    background: 'var(--accent-gradient)',
                  }}
                />
                {t('extensionWelcome.badge')}
              </span>

              <h2
                id="extension-welcome-title"
                className="text-[19px] font-bold tracking-[-0.025em] text-slate-900 dark:text-white leading-snug"
              >
                {t('extensionWelcome.title')}
              </h2>

              <p
                id="extension-welcome-desc"
                className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-[36ch]"
              >
                {t('extensionWelcome.subtitle')}
              </p>
            </div>

            {/* 3 Ultra-Compact Benefits */}
            <ul className="mt-5 space-y-2 rounded-xl border border-slate-200/80 dark:border-white/[0.07] bg-slate-50/80 dark:bg-white/[0.025] p-3">
              {benefits.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-center gap-2.5 text-[11.5px] font-medium text-slate-700 dark:text-slate-200"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.08] shrink-0">
                    {item.icon}
                  </span>
                  <span className="leading-snug">{item.text}</span>
                </li>
              ))}
            </ul>

            {/* Footer Actions */}
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleInstall}
                className="octoheft-btn-accent w-full px-4 py-2.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98]"
              >
                <Puzzle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t('extensionWelcome.installBtn')}</span>
                <ExternalLink className="h-3.5 w-3.5 opacity-85 shrink-0" aria-hidden="true" />
              </button>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => goToStep(1)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0 rtl:rotate-180" aria-hidden="true" />
                  <span>{t('extensionWelcome.backBtn')}</span>
                </button>

                <button
                  type="button"
                  onClick={dismiss}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-white/[0.05] transition-colors"
                >
                  {t('extensionWelcome.laterBtn')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
