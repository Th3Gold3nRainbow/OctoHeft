import React, { useState, useEffect, useRef } from 'react';
import {
  AppSettings,
  BrowserIntegrationReport,
  CategoryRoutes,
  DownloadCategory,
  ImportStateResult,
  LogEntry,
  ShellIntegrationStatus,
} from '../types';
import {
  useI18n,
  SUPPORTED_LANGUAGES,
  LanguageCode,
} from '../i18n';
import { playCompletionChime } from '../utils';
import { handleDelegatedSpotlightMove } from '../utils/spotlight';
import { useTheme, ACCENT_PRESETS, SURFACE_PRESETS } from '../hooks/useTheme';
import { useToast } from '../context/ToastContext';
import {
  X,
  Sliders,
  Check,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Puzzle,
  Wrench,
  FolderOpen,
  Languages,
  Palette,
  Volume2,
  Bell,
  Layers,
  FileType,
  Folder,
  Download,
  ExternalLink,
  ChevronDown,
  Monitor,
  Link2,
  ShieldCheck,
  Database,
  Upload,
  FileText,
  Trash2,
  Eye,
  RefreshCw,
} from 'lucide-react';
import { invoke } from '@tauri-apps/api/core';

const CHROME_WEB_STORE_URL =
  'https://chromewebstore.google.com/detail/aibolmgfkghipkcfafhloliegldllgop';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsSaved?: (settings: AppSettings) => void;
  onOpenBrowserWizard?: () => void;
  onStateImported?: () => void;
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onSettingsSaved,
  onOpenBrowserWizard,
  onStateImported,
}) => {
  const { t, language, setLanguage } = useI18n();
  const { theme, accent, setAccent, surface, setSurface } = useTheme();
  const { toastsEnabled, setToastsEnabled, toast } = useToast();
  const [activeTab, setActiveTab] = useState<'general' | 'fileTypes' | 'saveTo' | 'browser'>(
    'general'
  );
  const [draft, setDraft] = useState<AppSettings>({
    language: language || 'en',
    intercept_extensions: '',
    sound_on_complete: true,
    default_download_dir: '',
    use_category_subfolders: true,
    max_connections_per_download: 8,
    ask_before_download: false,
  });
  const [browserReport, setBrowserReport] = useState<BrowserIntegrationReport | null>(null);
  const [browserActionMessage, setBrowserActionMessage] = useState<string | null>(null);
  const [isBrowserAdvancedOpen, setIsBrowserAdvancedOpen] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  // A. Windows Shell Integration
  const [shellStatus, setShellStatus] = useState<ShellIntegrationStatus | null>(null);
  const [shellPendingKey, setShellPendingKey] = useState<'autostart' | 'context_menu' | 'uri_scheme' | null>(null);

  // B. Category Folders Routing
  const [categoryRoutes, setCategoryRoutes] = useState<CategoryRoutes | null>(null);
  const [categoryUpdating, setCategoryUpdating] = useState<DownloadCategory | 'reset' | null>(null);

  // D. Backup & Diagnostics (collapsed by default; logs loaded only on demand)
  const [isBackupDiagnosticsOpen, setIsBackupDiagnosticsOpen] = useState(false);
  const [isBackupBusy, setIsBackupBusy] = useState(false);
  const [showLogsPreview, setShowLogsPreview] = useState(false);
  const [diagnosticLogs, setDiagnosticLogs] = useState<LogEntry[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  const loadBrowserReport = () => {
    invoke<BrowserIntegrationReport>('get_browser_integration_status')
      .then(setBrowserReport)
      .catch(console.error);
  };

  const loadShellStatus = () => {
    invoke<ShellIntegrationStatus>('get_shell_integration_status')
      .then(setShellStatus)
      .catch(console.error);
  };

  const loadCategoryRoutes = () => {
    invoke<CategoryRoutes>('get_category_routes')
      .then(setCategoryRoutes)
      .catch(console.error);
  };

  useEffect(() => {
    if (!isOpen) return;
    setSavedSuccess(false);
    setBrowserActionMessage(null);
    setIsBrowserAdvancedOpen(false);
    setIsBackupDiagnosticsOpen(false);
    setShowLogsPreview(false);
    invoke<AppSettings>('get_app_settings')
      .then((res) => {
        if (res) {
          setDraft({
            ...res,
            use_category_subfolders: res.use_category_subfolders ?? true,
            ask_before_download: res.ask_before_download ?? false,
          });
        }
      })
      .catch(console.error);
    loadBrowserReport();
    loadShellStatus();
    loadCategoryRoutes();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLanguageChange = async (next: LanguageCode) => {
    setDraft((prev) => ({ ...prev, language: next }));
    await setLanguage(next);
  };

  const handleRestoreDefaultExtensions = async () => {
    try {
      const defaults = await invoke<string>('get_default_intercept_extensions');
      setDraft((prev) => ({ ...prev, intercept_extensions: defaults }));
    } catch (err) {
      console.error(err);
    }
  };

  const handleBrowseFolder = async () => {
    try {
      const picked = await invoke<string | null>('pick_download_folder', {
        title: t('settings.defaultFolderLabel'),
      });
      if (picked) {
        setDraft((prev) => ({ ...prev, default_download_dir: picked }));
      }
    } catch (err) {
      alert(t('settings.pickFolderError', { error: String(err) }));
    }
  };

  const handleRepairBrowserKeys = async () => {
    try {
      const updated = await invoke<BrowserIntegrationReport>('repair_browser_integration');
      setBrowserReport(updated);
      setBrowserActionMessage(t('settings.browserRepairedMsg'));
    } catch (err) {
      alert(t('settings.browserRepairError', { error: String(err) }));
    }
  };

  const handleOpenExtensionFolder = async () => {
    try {
      await invoke('open_extension_folder');
    } catch (err) {
      alert(t('browserModal.openFolderError', { error: String(err) }));
    }
  };

  const handleOpenChromeWebStore = async () => {
    try {
      await invoke('open_file', { path: CHROME_WEB_STORE_URL });
    } catch {
      window.open(CHROME_WEB_STORE_URL, '_blank', 'noopener,noreferrer');
    }
  };

  const handleToggleShellOption = async (
    key: 'autostart' | 'context_menu' | 'uri_scheme',
    nextValue: boolean
  ) => {
    if (!shellStatus || shellPendingKey) return;
    const prevStatus = shellStatus;
    setShellPendingKey(key);
    setShellStatus({ ...shellStatus, [key]: nextValue });

    const commandMap = {
      autostart: 'set_autostart',
      context_menu: 'set_context_menu',
      uri_scheme: 'set_uri_scheme',
    } as const;

    const labelMap = {
      autostart: t('settings.winAutostart'),
      context_menu: t('settings.winContextMenu'),
      uri_scheme: t('settings.winUriScheme'),
    };

    try {
      await invoke(commandMap[key], { enable: nextValue });
      toast.success(
        nextValue
          ? t('settings.winToggleEnabled', { feature: labelMap[key] })
          : t('settings.winToggleDisabled', { feature: labelMap[key] })
      );
    } catch (err) {
      setShellStatus(prevStatus);
      toast.error(t('settings.winToggleError', { error: String(err) }));
    } finally {
      setShellPendingKey(null);
    }
  };

  const handlePickCategoryFolder = async (category: DownloadCategory, displayName: string) => {
    if (categoryUpdating) return;
    setCategoryUpdating(category);
    try {
      const picked = await invoke<string | null>('pick_download_folder', {
        title: `${t('settings.categoryFoldersTitle')} — ${displayName}`,
      });
      if (picked) {
        await invoke('set_category_route', {
          category,
          customPath: picked,
        });
        const updated = await invoke<CategoryRoutes>('get_category_routes');
        setCategoryRoutes(updated);
        toast.success(t('settings.categoryRouteSaved', { category: displayName }), picked);
      }
    } catch (err) {
      toast.error(t('settings.categoryRouteError', { error: String(err) }));
    } finally {
      setCategoryUpdating(null);
    }
  };

  const handleResetCategoryRoutes = async () => {
    if (categoryUpdating) return;
    setCategoryUpdating('reset');
    try {
      await invoke('reset_category_routes');
      const updated = await invoke<CategoryRoutes>('get_category_routes');
      setCategoryRoutes(updated);
      toast.success(t('settings.categoryRoutesResetDone'));
    } catch (err) {
      toast.error(t('settings.categoryRouteError', { error: String(err) }));
    } finally {
      setCategoryUpdating(null);
    }
  };

  const getCategoryDisplayName = (cat: DownloadCategory, fallback: string): string => {
    switch (cat) {
      case 'compressed':
        return t('sidebar.category.compressed');
      case 'programs':
        return t('sidebar.category.programs');
      case 'video':
        return t('sidebar.category.video');
      case 'audio':
        return t('sidebar.category.audio');
      case 'documents':
        return t('sidebar.category.documents');
      case 'other':
        return t('settings.categoryOther');
      default:
        return fallback;
    }
  };

  const formatRouteDisplayPath = (baseDir: string, relativePath: string, customPath?: string): string => {
    if (customPath && customPath.trim()) return customPath;
    const cleanBase = (baseDir || '').replace(/[\\/]+$/, '');
    if (!relativePath) return cleanBase || '.';
    return cleanBase ? `${cleanBase}\\${relativePath}` : relativePath;
  };

  const handleExportStateJson = async () => {
    if (isBackupBusy) return;
    setIsBackupBusy(true);
    try {
      const json = await invoke<string>('export_state_json');
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerFileDownload(`octoheft-backup-${dateStr}.json`, json, 'application/json;charset=utf-8');
      toast.success(t('settings.backupExportSuccess'));
    } catch (err) {
      toast.error(t('settings.backupExportError', { error: String(err) }));
    } finally {
      setIsBackupBusy(false);
    }
  };

  const handleImportStateFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isBackupBusy) return;

    setIsBackupBusy(true);
    try {
      const jsonText = await file.text();
      const result = await invoke<ImportStateResult>('import_state_json', { json: jsonText });
      onStateImported?.();
      toast.success(
        t('settings.backupImportSuccess', {
          tasks: result.tasks_imported,
          queues: result.queues_imported,
        })
      );
    } catch (err) {
      toast.error(t('settings.backupImportError', { error: String(err) }));
    } finally {
      setIsBackupBusy(false);
    }
  };

  const handleFetchDiagnosticLogs = async () => {
    setIsLoadingLogs(true);
    try {
      const logs = await invoke<LogEntry[]>('get_diagnostic_logs');
      setDiagnosticLogs(Array.isArray(logs) ? logs : []);
    } catch (err) {
      toast.error(t('settings.logsLoadError', { error: String(err) }));
    } finally {
      setIsLoadingLogs(false);
    }
  };

  const handleToggleLogsPreview = async () => {
    if (showLogsPreview) {
      setShowLogsPreview(false);
      return;
    }
    setShowLogsPreview(true);
    await handleFetchDiagnosticLogs();
  };

  const handleExportDiagnosticLogs = async () => {
    if (isBackupBusy) return;
    setIsBackupBusy(true);
    try {
      const text = await invoke<string>('export_diagnostic_logs');
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerFileDownload(`octoheft-diagnostics-${dateStr}.log`, text, 'text/plain;charset=utf-8');
      toast.success(t('settings.logsExportSuccess'));
    } catch (err) {
      toast.error(t('settings.logsExportError', { error: String(err) }));
    } finally {
      setIsBackupBusy(false);
    }
  };

  const handleClearDiagnosticLogs = async () => {
    if (isBackupBusy) return;
    setIsBackupBusy(true);
    try {
      await invoke('clear_diagnostic_logs');
      setDiagnosticLogs([]);
      toast.success(t('settings.logsClearedSuccess'));
    } catch (err) {
      toast.error(t('settings.logsClearError', { error: String(err) }));
    } finally {
      setIsBackupBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const saved = await invoke<AppSettings>('save_app_settings', {
        settings: draft,
      });
      setDraft(saved);
      if (onSettingsSaved) {
        onSettingsSaved(saved);
      }
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        onClose();
      }, 650);
    } catch (err) {
      alert(t('settings.saveError', { error: String(err) }));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 dark:bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="octoheft-modal-glass w-full max-w-2xl rounded-2xl border backdrop-blur-xl flex flex-col max-h-[88vh] overflow-hidden">
        {/* Header */}
        <div className="octoheft-subcard flex items-center justify-between border-b border-slate-200 dark:border-white/[0.08] px-6 py-4 bg-slate-50/85 dark:bg-transparent">
          <div className="flex items-center gap-2.5">
            <div className="octoheft-accent-pill flex h-9 w-9 items-center justify-center rounded-xl border">
              <Sliders className="h-4 w-4" />
            </div>
            <div>
              <h2 id="settings-modal-title" className="text-display-gradient text-base">
                {t('settings.title')}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('settings.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-all duration-150 active:scale-[0.98]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Segmented 4-Tab Navigation */}
        <div className="octoheft-subcard flex border-b border-slate-200 dark:border-white/[0.08] bg-slate-50/60 dark:bg-black/15 px-6 py-2 gap-1.5 text-xs overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('general')}
            className={`py-1.5 px-3 rounded-lg font-medium border flex items-center gap-1.5 whitespace-nowrap transition-all duration-150 active:scale-[0.98] ${
              activeTab === 'general'
                ? 'octoheft-accent-pill font-semibold shadow-sm'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" /> {t('settings.tabGeneral')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('fileTypes')}
            className={`py-1.5 px-3 rounded-lg font-medium border flex items-center gap-1.5 whitespace-nowrap transition-all duration-150 active:scale-[0.98] ${
              activeTab === 'fileTypes'
                ? 'octoheft-accent-pill font-semibold shadow-sm'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FileType className="h-3.5 w-3.5" /> {t('settings.tabFileTypes')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('saveTo')}
            className={`py-1.5 px-3 rounded-lg font-medium border flex items-center gap-1.5 whitespace-nowrap transition-all duration-150 active:scale-[0.98] ${
              activeTab === 'saveTo'
                ? 'octoheft-accent-pill font-semibold shadow-sm'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Folder className="h-3.5 w-3.5" /> {t('settings.tabSaveTo')}
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('browser');
              loadBrowserReport();
            }}
            className={`py-1.5 px-3 rounded-lg font-medium border flex items-center gap-1.5 whitespace-nowrap transition-all duration-150 active:scale-[0.98] ${
              activeTab === 'browser'
                ? 'octoheft-accent-pill font-semibold shadow-sm'
                : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Puzzle className="h-3.5 w-3.5" /> {t('settings.tabBrowser')}
          </button>
        </div>

        {/* Tab Contents */}
        <form
          onSubmit={handleSave}
          onMouseMove={handleDelegatedSpotlightMove}
          className="flex-1 overflow-y-auto p-6 space-y-5 text-xs"
        >
          {/* Tab 1: General */}
          {activeTab === 'general' && (
            <div className="space-y-4">
              {/* Language Selector */}
              <div className="octoheft-subcard octoheft-spotlight-card p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                <label
                  htmlFor="language-select"
                  className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2"
                >
                  <Languages className="h-4 w-4 octoheft-accent-primary" />
                  <span>{t('settings.languageLabel')}</span>
                </label>
                <select
                  id="language-select"
                  value={language}
                  onChange={(e) => handleLanguageChange(e.target.value as LanguageCode)}
                  className="w-full rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/30"
                >
                  {SUPPORTED_LANGUAGES.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.nativeName} ({opt.englishName})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">{t('settings.languageHelp')}</p>
              </div>

              {/* Dynamic Accent Color Swatches */}
              <div className="octoheft-subcard octoheft-spotlight-card p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <Palette className="h-4 w-4 octoheft-accent-primary" aria-hidden="true" />
                    <span>{t('settings.accentColor')}</span>
                  </div>
                  <span className="octoheft-accent-pill px-2 py-0.5 rounded-full border text-[11px] font-semibold">
                    {t(
                      (ACCENT_PRESETS.find((p) => p.id === accent) ?? ACCENT_PRESETS[0]).labelKey
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {t('settings.accentColorDesc')}
                </p>
                <div
                  role="group"
                  aria-label={t('settings.accentColor')}
                  className="flex flex-wrap items-center gap-3 pt-0.5"
                >
                  {ACCENT_PRESETS.map((preset) => {
                    const isSelected = accent === preset.id;
                    const swatchColor = theme === 'dark' ? preset.dark : preset.light;
                    const label = t(preset.labelKey);
                    const needsDarkCheck =
                      theme === 'dark' &&
                      (preset.id === 'electric-cyan' ||
                        preset.id === 'emerald' ||
                        preset.id === 'violet' ||
                        preset.id === 'coral');

                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setAccent(preset.id)}
                        title={label}
                        aria-label={label}
                        aria-pressed={isSelected}
                        style={{
                          background: preset.gradient ?? swatchColor,
                          ...(isSelected
                            ? {
                                boxShadow: `0 0 0 2px ${
                                  theme === 'dark' ? '#0c0d12' : '#f8fafc'
                                }, 0 0 0 4px ${swatchColor}`,
                              }
                            : undefined),
                        }}
                        className={`w-8 h-8 rounded-full inline-flex items-center justify-center transition-transform duration-150 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-50 dark:focus-visible:ring-offset-slate-900 ${
                          isSelected ? 'scale-105' : 'ring-1 ring-black/10 dark:ring-white/15'
                        }`}
                      >
                        {isSelected && (
                          <Check
                            className={`h-4 w-4 stroke-[2.75] ${
                              needsDarkCheck ? 'text-slate-950' : 'text-white'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3 Dark Surface Theme Preview Cards (Midnight / Graphite / OLED) */}
              <div className="octoheft-subcard octoheft-spotlight-card p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                    <Layers className="h-4 w-4 octoheft-accent-primary" aria-hidden="true" />
                    <span>{t('settings.surfaceTheme')}</span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300">
                    {theme === 'dark'
                      ? t((SURFACE_PRESETS.find((p) => p.id === surface) ?? SURFACE_PRESETS[0]).labelKey)
                      : t('settings.surfaceDarkOnlyHint')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {t('settings.surfaceThemeDesc')}
                </p>

                <div
                  role="group"
                  aria-label={t('settings.surfaceTheme')}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-0.5"
                >
                  {SURFACE_PRESETS.map((preset) => {
                    const isSelected = surface === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setSurface(preset.id)}
                        aria-pressed={isSelected}
                        className={`octoheft-spotlight-card group text-start rounded-xl p-2.5 border transition-all duration-150 active:scale-[0.98] ${
                          isSelected
                            ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] bg-white dark:bg-white/[0.04] shadow-sm'
                            : 'border-slate-200 dark:border-white/[0.08] bg-white/70 dark:bg-black/20 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        {/* Mini Visual Preview Swatch */}
                        <div
                          className="relative h-14 w-full rounded-lg p-1.5 border overflow-hidden mb-2 flex gap-1.5"
                          style={{
                            backgroundColor: preset.canvas,
                            borderColor: preset.border,
                          }}
                        >
                          <div
                            className="w-5 h-full rounded-sm border"
                            style={{
                              backgroundColor: preset.subcard,
                              borderColor: preset.border,
                            }}
                          />
                          <div className="flex-1 flex flex-col gap-1">
                            <div
                              className="h-3 w-full rounded-sm border"
                              style={{
                                backgroundColor: preset.card,
                                borderColor: preset.border,
                              }}
                            />
                            <div
                              className="flex-1 w-full rounded-sm border p-1 flex flex-col justify-between"
                              style={{
                                backgroundColor: preset.card,
                                borderColor: preset.border,
                              }}
                            >
                              <div
                                className="h-1 w-2/3 rounded-full"
                                style={{ background: 'var(--accent-gradient)' }}
                              />
                              <div className="h-1 w-1/2 rounded-full bg-white/15" />
                            </div>
                          </div>
                          {isSelected && (
                            <span
                              className="absolute top-1.5 right-1.5 flex h-4 w-4 items-center justify-center rounded-full text-white shadow"
                              style={{ backgroundColor: 'var(--accent-primary)' }}
                            >
                              <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
                            </span>
                          )}
                        </div>

                        <div className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                          {t(preset.labelKey)}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                          {t(preset.descKey)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Parallel Connections Setting */}
              <div className="octoheft-subcard octoheft-spotlight-card p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="settings-connections-slider"
                    className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2"
                  >
                    <Sliders className="h-4 w-4 octoheft-accent-primary" />
                    <span>{t('settings.connectionsLabel')}</span>
                  </label>
                  <span className="accent-neon text-xs font-mono font-bold">
                    {t('settings.connectionsCount', { count: draft.max_connections_per_download || 8 })}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {t('settings.connectionsDesc')}
                </p>

                {/* Segmented Quick Preset Buttons */}
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 4, 8, 16].map((num) => {
                    const isSelected = (draft.max_connections_per_download || 8) === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, max_connections_per_download: num }))
                        }
                        className={`py-1.5 px-2 rounded-lg font-mono text-xs font-medium transition-all border ${
                          isSelected
                            ? 'octoheft-btn-accent font-semibold'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>

                {/* Range Slider for granular selection from 1 to 16 */}
                <input
                  id="settings-connections-slider"
                  type="range"
                  min="1"
                  max="16"
                  step="1"
                  value={draft.max_connections_per_download || 8}
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (!isNaN(val)) {
                      setDraft((prev) => ({
                        ...prev,
                        max_connections_per_download: Math.min(16, Math.max(1, val)),
                      }));
                    }
                  }}
                  className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-slate-500 dark:text-slate-400">
                  <span>{t('settings.connectionsSingle')}</span>
                  <span>{t('settings.connectionsDefault')}</span>
                  <span>{t('settings.connectionsMax')}</span>
                </div>
              </div>

              {/* Completion Sound Setting */}
              <div className="octoheft-subcard octoheft-spotlight-card p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
                <label
                  htmlFor="settings-sound-complete"
                  className="flex items-start gap-3 cursor-pointer flex-1"
                >
                  <input
                    id="settings-sound-complete"
                    type="checkbox"
                    checked={draft.sound_on_complete}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, sound_on_complete: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 cursor-pointer shrink-0"
                  />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {t('settings.soundOnComplete')}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                      {t('settings.soundDesc')}
                    </div>
                  </div>
                </label>

                <button
                  type="button"
                  onClick={() => playCompletionChime()}
                  className="octoheft-subcard px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-[var(--accent-border)] text-slate-800 dark:text-slate-200 font-medium flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <Volume2 className="h-3.5 w-3.5 octoheft-accent-primary" />
                  <span>{t('settings.testChime')}</span>
                </button>
              </div>

              {/* Toast Notifications Toggle Card */}
              <label
                htmlFor="settings-toast-notifications"
                className="octoheft-subcard octoheft-spotlight-card p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4 cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
              >
                <div className="flex-1 min-w-0 pe-2">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Bell className="h-4 w-4 octoheft-accent-primary shrink-0" aria-hidden="true" />
                    <span>{t('settings.toastNotifications')}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {t('settings.toastNotificationsDesc')}
                  </div>
                </div>

                <div className="relative inline-flex items-center shrink-0">
                  <input
                    id="settings-toast-notifications"
                    type="checkbox"
                    checked={toastsEnabled}
                    onChange={(e) => setToastsEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-[var(--accent-primary)]/40 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-[var(--accent-primary)]" />
                </div>
              </label>

              {/* Windows Shell Integration Card */}
              <div className="octoheft-subcard octoheft-spotlight-card p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/[0.08] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Monitor className="h-4 w-4 octoheft-accent-primary shrink-0" aria-hidden="true" />
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {t('settings.winIntegrationTitle')}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                    Windows 10 / 11
                  </span>
                </div>

                <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {[
                    {
                      key: 'autostart' as const,
                      id: 'settings-win-autostart',
                      icon: <Monitor className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />,
                      label: t('settings.winAutostart'),
                      desc: t('settings.winAutostartDesc'),
                      checked: shellStatus?.autostart ?? false,
                    },
                    {
                      key: 'context_menu' as const,
                      id: 'settings-win-context-menu',
                      icon: <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />,
                      label: t('settings.winContextMenu'),
                      desc: t('settings.winContextMenuDesc'),
                      checked: shellStatus?.context_menu ?? false,
                    },
                    {
                      key: 'uri_scheme' as const,
                      id: 'settings-win-uri-scheme',
                      icon: <Link2 className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400 shrink-0" aria-hidden="true" />,
                      label: t('settings.winUriScheme'),
                      desc: t('settings.winUriSchemeDesc'),
                      checked: shellStatus?.uri_scheme ?? false,
                    },
                  ].map((item) => {
                    const isBusy = shellPendingKey === item.key || !shellStatus;
                    return (
                      <label
                        key={item.key}
                        htmlFor={item.id}
                        className={`flex items-center justify-between gap-4 py-2.5 first:pt-0.5 last:pb-0.5 ${
                          isBusy ? 'opacity-65 cursor-wait' : 'cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0 flex-1 pe-2">
                          <div className="font-medium text-slate-900 dark:text-slate-100 flex items-center gap-2">
                            {item.icon}
                            <span className="truncate">{item.label}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                            {item.desc}
                          </div>
                        </div>

                        <div className="relative inline-flex items-center shrink-0">
                          <input
                            id={item.id}
                            type="checkbox"
                            disabled={isBusy}
                            checked={item.checked}
                            onChange={(e) => handleToggleShellOption(item.key, e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className="w-10 h-5 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-[var(--accent-primary)]/40 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-[var(--accent-primary)]" />
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Collapsible Backup & Diagnostics Accordion (Collapsed by Default) */}
              <div className="octoheft-subcard rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200 dark:border-white/[0.08] overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isBackupDiagnosticsOpen}
                  onClick={() => setIsBackupDiagnosticsOpen((prev) => !prev)}
                  className="w-full px-4 py-3 flex items-center justify-between gap-2 text-start text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-white/[0.03] transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <Database className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />
                    <span>{t('settings.backupDiagTitle')}</span>
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-slate-500 dark:text-slate-400 transition-transform duration-200 shrink-0 ${
                      isBackupDiagnosticsOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                    isBackupDiagnosticsOpen
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-4 pb-4 pt-3 border-t border-slate-200/80 dark:border-white/[0.07] space-y-4">
                      {/* Backup & Restore */}
                      <div className="space-y-2">
                        <div>
                          <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                            {t('settings.backupSectionTitle')}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('settings.backupSectionDesc')}
                          </div>
                        </div>

                        <input
                          ref={importFileInputRef}
                          type="file"
                          accept=".json,application/json"
                          onChange={handleImportStateFileSelected}
                          className="hidden"
                        />

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isBackupBusy}
                            onClick={handleExportStateJson}
                            className="octoheft-subcard px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-white/[0.10] hover:border-[var(--accent-border)] text-slate-800 dark:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            <Download className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />
                            <span>{t('settings.exportStateBtn')}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBackupBusy}
                            onClick={() => importFileInputRef.current?.click()}
                            className="octoheft-subcard px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-white/[0.10] hover:border-[var(--accent-border)] text-slate-800 dark:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            <Upload className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                            <span>{t('settings.importStateBtn')}</span>
                          </button>
                        </div>
                      </div>

                      {/* Diagnostic Logs */}
                      <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.06] space-y-2">
                        <div>
                          <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                            {t('settings.logsSectionTitle')}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {t('settings.logsSectionDesc')}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isBackupBusy}
                            onClick={handleExportDiagnosticLogs}
                            className="octoheft-subcard px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-white/[0.10] hover:border-[var(--accent-border)] text-slate-800 dark:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            <FileText className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" aria-hidden="true" />
                            <span>{t('settings.exportLogsBtn')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleToggleLogsPreview}
                            className="octoheft-subcard px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-white/[0.10] hover:border-[var(--accent-border)] text-slate-800 dark:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Eye className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                            <span>{showLogsPreview ? t('settings.hideLogsBtn') : t('settings.viewLogsBtn')}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBackupBusy}
                            onClick={handleClearDiagnosticLogs}
                            className="octoheft-subcard px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-white/[0.10] hover:border-rose-400/60 dark:hover:border-rose-500/40 text-rose-700 dark:text-rose-400 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{t('settings.clearLogsBtn')}</span>
                          </button>
                        </div>

                        {showLogsPreview && (
                          <div className="mt-2 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-black/60 overflow-hidden">
                            <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-slate-200/80 dark:border-white/[0.06] bg-slate-50/80 dark:bg-white/[0.02]">
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {t('settings.logsCount', { count: diagnosticLogs.length })}
                              </span>
                              <button
                                type="button"
                                disabled={isLoadingLogs}
                                onClick={handleFetchDiagnosticLogs}
                                className="text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 transition-colors"
                              >
                                <RefreshCw className={`h-3 w-3 ${isLoadingLogs ? 'animate-spin' : ''}`} aria-hidden="true" />
                                <span>{t('settings.refreshLogsBtn')}</span>
                              </button>
                            </div>
                            <div
                              dir="ltr"
                              className="max-h-40 overflow-y-auto p-2.5 font-mono text-[10px] leading-relaxed space-y-1 selectable"
                            >
                              {isLoadingLogs ? (
                                <div className="text-slate-400">{t('settings.logsLoading')}</div>
                              ) : diagnosticLogs.length === 0 ? (
                                <div className="text-slate-400">{t('settings.logsEmpty')}</div>
                              ) : (
                                diagnosticLogs.slice(-60).map((entry, idx) => {
                                  const lvl = (entry.level || 'INFO').toUpperCase();
                                  const lvlClass =
                                    lvl === 'ERROR'
                                      ? 'text-rose-500 dark:text-rose-400'
                                      : lvl === 'WARN'
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : lvl === 'DEBUG'
                                          ? 'text-slate-400 dark:text-slate-500'
                                          : 'text-sky-600 dark:text-cyan-400';
                                  return (
                                    <div key={idx} className="break-all text-slate-700 dark:text-slate-300">
                                      <span className="text-slate-400 dark:text-slate-500">{entry.timestamp}</span>{' '}
                                      <span className={`font-semibold ${lvlClass}`}>[{lvl}]</span>{' '}
                                      <span>{entry.message}</span>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: File Types */}
          {activeTab === 'fileTypes' && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t('settings.fileTypesTitle')}</h3>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{t('settings.fileTypesDesc')}</p>
                </div>
                <button
                  type="button"
                  onClick={handleRestoreDefaultExtensions}
                  className="octoheft-subcard flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-400 dark:hover:border-cyan-400 hover:text-sky-700 dark:hover:text-cyan-300 font-medium transition-colors shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t('settings.restoreDefaults')}</span>
                </button>
              </div>

              <div className="octoheft-subcard p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                <label
                  htmlFor="intercept-extensions-textarea"
                  className="block font-semibold text-slate-800 dark:text-slate-200"
                >
                  {t('settings.fileTypesLabel')}
                </label>
                <textarea
                  id="intercept-extensions-textarea"
                  rows={6}
                  dir="ltr"
                  spellCheck={false}
                  value={draft.intercept_extensions}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, intercept_extensions: e.target.value }))
                  }
                  className="w-full rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-xs font-mono text-slate-900 dark:text-slate-100 leading-relaxed focus:border-sky-600 dark:focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('settings.fileTypesHint')}</p>
              </div>
            </div>
          )}

          {/* Tab 3: Save To */}
          {activeTab === 'saveTo' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-slate-100">{t('settings.saveToTitle')}</h3>
              </div>

              <div className="octoheft-subcard p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-3">
                <label
                  htmlFor="default-download-folder-input"
                  className="block font-semibold text-slate-800 dark:text-slate-200"
                >
                  {t('settings.defaultFolderLabel')}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="default-download-folder-input"
                    type="text"
                    dir="ltr"
                    spellCheck={false}
                    value={draft.default_download_dir}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, default_download_dir: e.target.value }))
                    }
                    className="flex-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 focus:border-sky-600 dark:focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                  <button
                    type="button"
                    onClick={handleBrowseFolder}
                    className="octoheft-subcard px-3.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-sky-400 dark:hover:border-cyan-400 hover:bg-sky-50 dark:hover:bg-sky-950/60 text-slate-800 dark:text-slate-200 font-medium flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    <span>{t('settings.browseFolder')}</span>
                  </button>
                </div>
              </div>

              {/* Category Subfolders Toggle Card */}
              <label
                htmlFor="settings-category-subfolders"
                className="octoheft-subcard p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4 cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
              >
                <div className="flex-1 min-w-0 pe-2">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Folder className="h-4 w-4 text-sky-600 dark:text-cyan-400 shrink-0" />
                    <span>{t('settings.useSubfolders')}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {t('settings.useSubfoldersDesc')}
                  </div>
                </div>

                <div className="relative inline-flex items-center shrink-0">
                  <input
                    id="settings-category-subfolders"
                    type="checkbox"
                    checked={draft.use_category_subfolders}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        use_category_subfolders: e.target.checked,
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-sky-500/40 dark:peer-focus:ring-cyan-400/40 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-sky-600 dark:peer-checked:bg-cyan-500" />
                </div>
              </label>

              {/* IDM-Style Prompt / Always Ask Where to Save Toggle Card */}
              <label
                htmlFor="settings-ask-before-download"
                className="octoheft-subcard p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4 cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
              >
                <div className="flex-1 min-w-0 pe-2">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Download className="h-4 w-4 text-sky-600 dark:text-cyan-400 shrink-0" />
                    <span>{t('settings.askBeforeDownload')}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                    {t('settings.askBeforeDownloadDesc')}
                  </div>
                </div>

                <div className="relative inline-flex items-center shrink-0">
                  <input
                    id="settings-ask-before-download"
                    type="checkbox"
                    checked={draft.ask_before_download ?? false}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        ask_before_download: e.target.checked,
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-sky-500/40 dark:peer-focus:ring-cyan-400/40 rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-sky-600 dark:peer-checked:bg-cyan-500" />
                </div>
              </label>

              {/* Per-Category Custom Folders Card */}
              <div className="octoheft-subcard octoheft-spotlight-card p-4 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/[0.08] space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <FolderOpen className="h-4 w-4 octoheft-accent-primary shrink-0" aria-hidden="true" />
                      <span>{t('settings.categoryFoldersTitle')}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {t('settings.categoryFoldersDesc')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={categoryUpdating !== null}
                    onClick={handleResetCategoryRoutes}
                    className="octoheft-subcard flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-white/[0.10] text-slate-700 dark:text-slate-300 hover:border-[var(--accent-border)] hover:text-slate-900 dark:hover:text-white text-[11px] font-medium transition-colors shrink-0 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{t('settings.categoryResetBtn')}</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-200/80 dark:divide-white/[0.06]">
                  {(categoryRoutes?.routes || []).map((route) => {
                    const displayName = getCategoryDisplayName(route.category, route.name);
                    const fullPath = formatRouteDisplayPath(
                      categoryRoutes?.base_download_dir || draft.default_download_dir,
                      route.relative_path,
                      route.custom_path
                    );
                    const isCustom = Boolean(route.custom_path && route.custom_path.trim());
                    return (
                      <div
                        key={route.category}
                        className="flex items-center justify-between gap-3 py-2 first:pt-0.5 last:pb-0.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {displayName}
                            </span>
                            {isCustom && (
                              <span className="octoheft-accent-pill px-1.5 py-0.5 rounded text-[9.5px] font-mono font-semibold border shrink-0">
                                {t('settings.categoryCustomBadge')}
                              </span>
                            )}
                          </div>
                          <div
                            dir="ltr"
                            title={fullPath}
                            className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5"
                          >
                            {fullPath}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={categoryUpdating !== null}
                          onClick={() => handlePickCategoryFolder(route.category, displayName)}
                          title={t('settings.categoryPickFolderTitle')}
                          aria-label={`${t('settings.categoryPickFolderTitle')}: ${displayName}`}
                          className="octoheft-subcard p-2 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-white/[0.10] hover:border-[var(--accent-border)] text-slate-700 dark:text-slate-200 transition-colors shrink-0 disabled:opacity-50"
                        >
                          <FolderOpen className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Tab 4: Browser Integration */}
          {activeTab === 'browser' && (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="block font-semibold text-slate-900 dark:text-slate-100">
                    {t('settings.browserTitle')}
                  </span>
                  <span className="block text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    {t('settings.browserSubtitle')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleOpenChromeWebStore}
                  className="octoheft-btn-accent px-3.5 py-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all duration-150 active:scale-[0.98] shrink-0"
                >
                  <Puzzle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t('settings.browserInstallStoreBtn')}</span>
                  <ExternalLink className="h-3 w-3 opacity-85 shrink-0" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-2">
                {(browserReport?.browsers || []).map((b) => {
                  const isConnected = b.installed && b.registry_registered && b.manifest_exists;
                  const isFirefox = b.id === 'firefox';
                  return (
                    <div
                      key={b.id}
                      className="octoheft-subcard octoheft-spotlight-card flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700"
                    >
                      <div className="min-w-0 pe-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                          <span className="truncate">{b.name}</span>
                          {isFirefox && (
                            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-slate-200/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-400 border border-slate-300/70 dark:border-white/[0.10] shrink-0">
                              {t('settings.browserManualBadge')}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5" dir="ltr">
                          {b.registry_key}
                        </div>
                      </div>
                      {!b.installed ? (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                          {t('settings.browserNotDetected')}
                        </span>
                      ) : isConnected ? (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/40 flex items-center gap-1.5 shrink-0">
                          <CheckCircle2 className="h-3.5 w-3.5" /> {t('settings.browserConnected')}
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/40 flex items-center gap-1.5 shrink-0">
                          <AlertCircle className="h-3.5 w-3.5" /> {t('settings.browserNeedsRepair')}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {browserActionMessage && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-300 text-[11px] flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{browserActionMessage}</span>
                </div>
              )}

              {/* Direct Repair Action */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRepairBrowserKeys}
                  className="octoheft-subcard px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-white/20 text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-2 transition-colors active:scale-[0.98]"
                >
                  <Wrench className="h-3.5 w-3.5 octoheft-accent-primary shrink-0" />
                  <span>{t('settings.browserRepairBtn')}</span>
                </button>
              </div>

              {/* Collapsible Advanced / Manual Install Accordion (Collapsed by Default) */}
              <div className="octoheft-subcard rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200 dark:border-white/[0.08] overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isBrowserAdvancedOpen}
                  onClick={() => setIsBrowserAdvancedOpen((prev) => !prev)}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-start text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-white/[0.03] transition-colors"
                >
                  <span>{t('settings.browserAdvancedTitle')}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-slate-500 dark:text-slate-400 transition-transform duration-200 shrink-0 ${
                      isBrowserAdvancedOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                    isBrowserAdvancedOpen
                      ? 'grid-rows-[1fr] opacity-100'
                      : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200/80 dark:border-white/[0.07] space-y-3">
                      {browserReport && (
                        <div className="space-y-1 text-[10px] font-mono text-slate-600 dark:text-slate-300">
                          <div className="truncate" dir="ltr">
                            <span className="text-slate-500 dark:text-slate-400">
                              {t('settings.browserExtDir')}
                            </span>{' '}
                            {browserReport.extension_dir}
                          </div>
                          <div className="truncate" dir="ltr">
                            <span className="text-slate-500 dark:text-slate-400">
                              {t('settings.browserManifest')}
                            </span>{' '}
                            {browserReport.manifest_path}
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleOpenExtensionFolder}
                          className="octoheft-subcard px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-white/[0.10] hover:border-slate-400 dark:hover:border-white/20 text-slate-800 dark:text-slate-200 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors"
                        >
                          <FolderOpen className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>{t('settings.browserOpenFolderBtn')}</span>
                        </button>

                        {onOpenBrowserWizard && (
                          <button
                            type="button"
                            onClick={onOpenBrowserWizard}
                            className="octoheft-subcard px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900/80 border border-slate-300 dark:border-white/[0.10] hover:border-slate-400 dark:hover:border-white/20 text-slate-700 dark:text-slate-300 text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Puzzle className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                            <span>{t('settings.browserWizardBtn')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-4 flex items-center justify-between border-t border-slate-200 dark:border-slate-700">
            {savedSuccess ? (
              <span className="text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 text-xs font-semibold">
                <CheckCircle2 className="h-4 w-4" /> {t('settings.saved')}
              </span>
            ) : (
              <div />
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-all duration-150 active:scale-[0.98]"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                className="octoheft-btn-accent px-5 py-2 rounded-lg text-xs font-semibold border transition-all duration-150 active:scale-[0.98]"
              >
                {t('common.saveSettings')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
