export type FileBadgeKind =
  | 'archive'
  | 'program'
  | 'disc'
  | 'video'
  | 'audio'
  | 'document'
  | 'other';

export interface FileTypeBadgeStyle {
  kind: FileBadgeKind;
  label: string;
  containerClass: string;
  iconClass: string;
}

const ARCHIVE_EXTS = new Set([
  'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'zst', 'cab', 'lz4',
]);

const DISC_EXTS = new Set([
  'iso', 'img', 'vhd', 'vhdx', 'wim', 'bin', 'nrg', 'mdf',
]);

const PROGRAM_EXTS = new Set([
  'exe', 'msi', 'msix', 'msixbundle', 'app', 'dmg', 'appimage', 'deb', 'rpm', 'apk', 'pkg', 'bat', 'cmd', 'ps1',
]);

const VIDEO_EXTS = new Set([
  'mp4', 'mkv', 'webm', 'mov', 'avi', 'flv', 'wmv', 'm4v', 'mpeg', 'mpg', 'ts', 'm3u8', 'mpd',
]);

const AUDIO_EXTS = new Set([
  'mp3', 'flac', 'wav', 'aac', 'ogg', 'm4a', 'opus', 'wma', 'aiff', 'alac',
]);

const DOCUMENT_EXTS = new Set([
  'pdf', 'doc', 'docx', 'txt', 'csv', 'xlsx', 'xls', 'ppt', 'pptx', 'rtf', 'odt', 'ods', 'md', 'epub', 'json', 'xml',
]);

const SHORT_LABEL_OVERRIDES: Record<string, string> = {
  appimage: 'APP',
  msixbundle: 'MSIX',
  torrent: 'TORR',
  markdown: 'MD',
  jpeg: 'JPG',
};

const BADGE_STYLES: Record<FileBadgeKind, Omit<FileTypeBadgeStyle, 'label'>> = {
  archive: {
    kind: 'archive',
    containerClass:
      'bg-amber-500/[0.11] dark:bg-amber-400/[0.10] border-amber-500/25 dark:border-amber-400/20',
    iconClass: 'text-amber-700 dark:text-amber-300',
  },
  program: {
    kind: 'program',
    containerClass:
      'bg-blue-500/[0.11] dark:bg-blue-500/[0.12] border-blue-500/25 dark:border-blue-400/22',
    iconClass: 'text-blue-700 dark:text-blue-300',
  },
  disc: {
    kind: 'disc',
    containerClass:
      'bg-indigo-500/[0.11] dark:bg-violet-500/[0.12] border-indigo-500/25 dark:border-violet-400/24',
    iconClass: 'text-indigo-700 dark:text-violet-300',
  },
  video: {
    kind: 'video',
    containerClass:
      'bg-rose-500/[0.10] dark:bg-rose-500/[0.11] border-rose-500/25 dark:border-rose-400/22',
    iconClass: 'text-rose-700 dark:text-rose-300',
  },
  audio: {
    kind: 'audio',
    containerClass:
      'bg-emerald-500/[0.10] dark:bg-cyan-400/[0.10] border-emerald-500/25 dark:border-emerald-400/22',
    iconClass: 'text-emerald-700 dark:text-emerald-300',
  },
  document: {
    kind: 'document',
    containerClass:
      'bg-slate-500/[0.10] dark:bg-slate-400/[0.10] border-slate-400/28 dark:border-slate-400/20',
    iconClass: 'text-slate-700 dark:text-slate-300',
  },
  other: {
    kind: 'other',
    containerClass:
      'bg-slate-500/[0.08] dark:bg-white/[0.05] border-slate-300/80 dark:border-white/[0.10]',
    iconClass: 'text-slate-600 dark:text-slate-300',
  },
};

function extractExtension(fileName?: string): string {
  if (!fileName) return '';
  const cleaned = fileName.trim().split('?')[0].split('#')[0];
  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === cleaned.length - 1) return '';
  return cleaned.slice(lastDot + 1).toLowerCase();
}

export function getFileExtensionLabel(fileName?: string): string {
  const raw = extractExtension(fileName).replace(/[^a-z0-9]/g, '');
  if (!raw) return 'FILE';
  if (SHORT_LABEL_OVERRIDES[raw]) {
    return SHORT_LABEL_OVERRIDES[raw];
  }
  return raw.slice(0, 4).toUpperCase();
}

export function resolveFileBadgeKind(fileName?: string, category?: string): FileBadgeKind {
  const ext = extractExtension(fileName);
  if (ext) {
    if (DISC_EXTS.has(ext)) return 'disc';
    if (ARCHIVE_EXTS.has(ext)) return 'archive';
    if (PROGRAM_EXTS.has(ext)) return 'program';
    if (VIDEO_EXTS.has(ext)) return 'video';
    if (AUDIO_EXTS.has(ext)) return 'audio';
    if (DOCUMENT_EXTS.has(ext)) return 'document';
  }

  switch (category) {
    case 'compressed':
      return 'archive';
    case 'programs':
      return 'program';
    case 'video':
      return 'video';
    case 'audio':
      return 'audio';
    case 'documents':
      return 'document';
    default:
      return 'other';
  }
}

export function getFileTypeBadgeStyle(fileName?: string, category?: string): FileTypeBadgeStyle {
  const base = BADGE_STYLES[resolveFileBadgeKind(fileName, category)];
  return {
    ...base,
    label: getFileExtensionLabel(fileName),
  };
}
