import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

export const CURRENT_NATIVE_VERSION = 1;
const API_BASE = import.meta.env.VITE_API_URL || '/api';
const APPLIED_VERSION_KEY = 'kanna-gym-ota-version';
const PENDING_SILENT_KEY = 'kanna-gym-ota-pending-version';

export interface OtaManifest {
  version: string | null;
  bundleUrl?: string;
  sizeMB?: number;
  updateType: 'silent' | 'major' | 'none';
  minNativeVersion?: number;
  apkUrl?: string;
  notes?: string;
}

export type PendingPromptUpdate =
  | { kind: 'major'; version: string; bundleUrl: string; sizeMB: number; notes: string }
  | { kind: 'native'; version: string; apkUrl: string; notes: string };

/** Must run once on every launch so Capgo marks the bundle healthy (prevents rollback). */
export async function markAppReady(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CapacitorUpdater.notifyAppReady();
  } catch {
    // ignore outside native runtime
  }
}

/**
 * Smart Hybrid OTA check:
 *  - Small updates (`updateType === 'silent'` and <= 3.5 MB): silently downloads
 *    in the background and applies automatically on next app open (zero popup!).
 *  - Large / whole-UI updates (`updateType === 'major'` or > 3.5 MB): returns a
 *    prompt object so App.tsx shows a clean "Update now" button.
 *  - Native APK changes (`minNativeVersion > CURRENT_NATIVE_VERSION`): returns a
 *    native prompt object with a 1-tap APK download button.
 */
export async function checkForOtaUpdate(): Promise<PendingPromptUpdate | null> {
  if (!Capacitor.isNativePlatform() || !navigator.onLine) return null;

  try {
    const res = await fetch(`${API_BASE}/app/version`, { method: 'GET' });
    if (!res.ok) return null;
    const json = await res.json();
    const manifest = json?.data as OtaManifest | undefined;
    if (!manifest || !manifest.version || manifest.updateType === 'none') return null;

    // 1. Native Android update required (rare — e.g. new Android permissions/icon)
    if ((manifest.minNativeVersion || 1) > CURRENT_NATIVE_VERSION && manifest.apkUrl) {
      return {
        kind: 'native',
        version: manifest.version,
        apkUrl: manifest.apkUrl,
        notes: manifest.notes || 'A new app version is available.',
      };
    }

    const currentApplied = localStorage.getItem(APPLIED_VERSION_KEY);
    const pendingSilent = localStorage.getItem(PENDING_SILENT_KEY);
    if (currentApplied === manifest.version || !manifest.bundleUrl) return null;

    const isMajor = manifest.updateType === 'major' || (manifest.sizeMB || 0) > 3.5;

    // 2. Major / whole-UI update -> show visible "Update now" button to user!
    if (isMajor) {
      return {
        kind: 'major',
        version: manifest.version,
        bundleUrl: manifest.bundleUrl,
        sizeMB: manifest.sizeMB || 0,
        notes: manifest.notes || 'Major update with new design and features.',
      };
    }

    // 3. Small update -> silently download in background & apply on next open!
    if (pendingSilent === manifest.version) return null;
    const bundle = await CapacitorUpdater.download({
      url: manifest.bundleUrl,
      version: manifest.version,
    });
    await CapacitorUpdater.next({ id: bundle.id });
    localStorage.setItem(PENDING_SILENT_KEY, manifest.version);
    localStorage.setItem(APPLIED_VERSION_KEY, manifest.version);
    return null;
  } catch {
    return null;
  }
}

/** Downloads and immediately switches into a major OTA bundle when user taps "Update now". */
export async function applyMajorOtaUpdate(update: Extract<PendingPromptUpdate, { kind: 'major' }>): Promise<void> {
  const bundle = await CapacitorUpdater.download({
    url: update.bundleUrl,
    version: update.version,
  });
  localStorage.setItem(APPLIED_VERSION_KEY, update.version);
  localStorage.removeItem(PENDING_SILENT_KEY);
  await CapacitorUpdater.set({ id: bundle.id });
}
