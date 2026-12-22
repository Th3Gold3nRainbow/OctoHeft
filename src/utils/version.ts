import { getVersion } from '@tauri-apps/api/app';
import pkg from '../../package.json';

/**
 * Static build-time version from package.json (e.g. "3.0.0").
 * Guarantees immediate zero-flicker rendering on initial frame.
 */
export const APP_VERSION: string = pkg.version;

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string | null;
}

/**
 * Parses and normalizes SemVer tags such as "v3", "v3.0", "v3.0.0", "3.0.0+build",
 * or "v3.0.0-rc.1" into numeric [major, minor, patch] + optional prerelease.
 */
export function parseSemver(version: string): ParsedSemver | null {
  if (!version || typeof version !== 'string') return null;
  const trimmed = version.trim().replace(/^[vV]+/, '').trim();
  if (!trimmed) return null;

  // Build metadata (+...) does not affect SemVer precedence
  const withoutBuild = trimmed.split('+')[0].trim();
  if (!withoutBuild) return null;

  const dashIdx = withoutBuild.indexOf('-');
  const corePart = (dashIdx >= 0 ? withoutBuild.slice(0, dashIdx) : withoutBuild).trim();
  const prerelease =
    dashIdx >= 0 ? withoutBuild.slice(dashIdx + 1).trim() || null : null;

  const segments = corePart.split('.');
  if (segments.length === 0 || segments.length > 3) return null;

  const nums: number[] = [];
  for (const seg of segments) {
    if (!/^\d+$/.test(seg)) return null;
    nums.push(Number(seg));
  }

  return {
    major: nums[0],
    minor: nums[1] ?? 0,
    patch: nums[2] ?? 0,
    prerelease,
  };
}

/**
 * Strict numeric SemVer comparison.
 * Returns 1 if remote > current, -1 if remote < current, 0 if equal or unparseable.
 */
export function compareSemver(remote: string, current: string): number {
  const r = parseSemver(remote);
  const c = parseSemver(current);
  if (!r || !c) return 0;

  if (r.major !== c.major) return r.major > c.major ? 1 : -1;
  if (r.minor !== c.minor) return r.minor > c.minor ? 1 : -1;
  if (r.patch !== c.patch) return r.patch > c.patch ? 1 : -1;

  // Release without prerelease takes precedence over prerelease (3.0.0 > 3.0.0-rc.1)
  if (r.prerelease === c.prerelease) return 0;
  if (!r.prerelease) return 1;
  if (!c.prerelease) return -1;

  const rIds = r.prerelease.split('.');
  const cIds = c.prerelease.split('.');
  const maxLen = Math.max(rIds.length, cIds.length);
  for (let i = 0; i < maxLen; i++) {
    const a = rIds[i];
    const b = cIds[i];
    if (a === undefined) return -1;
    if (b === undefined) return 1;
    const aNum = /^\d+$/.test(a);
    const bNum = /^\d+$/.test(b);
    if (aNum && bNum) {
      const diff = Number(a) - Number(b);
      if (diff !== 0) return diff > 0 ? 1 : -1;
    } else if (aNum !== bNum) {
      return aNum ? -1 : 1;
    } else if (a !== b) {
      return a > b ? 1 : -1;
    }
  }
  return 0;
}

/**
 * Returns true ONLY when `remote` is strictly newer than `current` (remote > current).
 * Normalizes "v3", "v3.0", "v3.0.0" -> [3, 0, 0] so identical versions never loop.
 */
export function isVersionNewer(remote: string, current: string): boolean {
  return compareSemver(remote, current) > 0;
}

/**
 * Formats a SemVer string cleanly for user-facing display badges:
 * - "3.0.0" / "v3.0.0" / "v3" -> "v3"
 * - "3.1.0" / "v3.1.0"        -> "v3.1"
 * - "3.1.2" / "v3.1.2"        -> "v3.1.2"
 */
export function formatDisplayVersion(version: string): string {
  const parsed = parseSemver(version);
  if (!parsed) {
    const clean = (version || '').trim().replace(/^[vV]+/, '');
    return clean ? `v${clean}` : 'v3';
  }

  let core = `${parsed.major}`;
  if (parsed.patch > 0) {
    core = `${parsed.major}.${parsed.minor}.${parsed.patch}`;
  } else if (parsed.minor > 0) {
    core = `${parsed.major}.${parsed.minor}`;
  }

  return parsed.prerelease ? `v${core}-${parsed.prerelease}` : `v${core}`;
}

/**
 * Asynchronously queries the native runtime version from Tauri's core app metadata,
 * falling back cleanly to the package.json version if running in a web/preview context.
 */
export async function fetchAppVersion(): Promise<string> {
  try {
    const v = await getVersion();
    if (v && typeof v === 'string' && v.trim().length > 0) {
      return v.trim();
    }
  } catch {
    // Non-Tauri runtime or restricted environment fallback
  }
  return APP_VERSION;
}
