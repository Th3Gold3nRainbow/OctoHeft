export const INTERNAL_TASK_REORDER_MIME = 'application/x-octoheft-task-reorder';

let internalRowDragActive = false;

export function setInternalRowDragActive(active: boolean): void {
  internalRowDragActive = active;
}

export function isInternalRowDragActive(): boolean {
  if (internalRowDragActive) return true;
  if (typeof document !== 'undefined') {
    return document.documentElement.classList.contains('is-file-dragging');
  }
  return false;
}

/**
 * Checks whether a DragEvent originates externally and carries a potential URL
 * payload, while strictly excluding internal DownloadTable row reordering and
 * Windows outbound file drags.
 */
export function isExternalUrlDragEvent(e: DragEvent): boolean {
  if (isInternalRowDragActive()) return false;
  const dt = e.dataTransfer;
  if (!dt) return false;

  const types = Array.from(dt.types || []);
  if (types.length === 0) return false;

  if (types.includes(INTERNAL_TASK_REORDER_MIME)) {
    return false;
  }

  // Browser links provide text/uri-list (+ text/plain); dragged selected URLs provide text/plain.
  if (types.includes('text/uri-list')) {
    return true;
  }

  // Ignore pure local file drops from Explorer (Files without URI list).
  if (types.includes('Files')) {
    return false;
  }

  return types.includes('text/plain');
}

/**
 * Extracts and validates the first http:// or https:// URL from a drop DataTransfer.
 */
export function extractHttpUrlFromDataTransfer(dt: DataTransfer | null): string | null {
  if (!dt) return null;

  const candidates: string[] = [];

  const uriList = dt.getData('text/uri-list');
  if (uriList) {
    for (const rawLine of uriList.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (line && !line.startsWith('#')) {
        candidates.push(line);
      }
    }
  }

  const plainText = dt.getData('text/plain');
  if (plainText) {
    const trimmed = plainText.trim();
    if (trimmed) {
      candidates.push(trimmed);
      const match = trimmed.match(/https?:\/\/[^\s<>"'`]+/i);
      if (match?.[0]) {
        candidates.push(match[0]);
      }
    }
  }

  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      // Try next candidate
    }
  }

  return null;
}
