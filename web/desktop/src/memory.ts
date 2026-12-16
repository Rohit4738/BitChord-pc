import { app, type BrowserWindow } from 'electron';
import { execFile } from 'node:child_process';
import { join } from 'node:path';

export interface DesktopMemoryStats {
  totalWorkingSetMb: number;
  processCount: number;
}

/** Sums working-set RAM across all Electron main, GPU, network, and renderer processes. */
export function getMemoryStats(): DesktopMemoryStats {
  const metrics = app.getAppMetrics();
  let totalKb = 0;
  for (const m of metrics) {
    totalKb += m.memory?.workingSetSize ?? 0;
  }
  return {
    totalWorkingSetMb: Math.round((totalKb / 1024) * 10) / 10,
    processCount: metrics.length,
  };
}

/** Sends a non-blocking Blink image/font cache + V8 GC trim signal to the renderer and compacts OS working sets. */
export function trimAppMemory(window: BrowserWindow | null): void {
  if (window && !window.isDestroyed?.()) {
    const wc = window.webContents as { send?: (ch: string) => void } | undefined;
    if (typeof wc?.send === 'function') wc.send('bitchord-memory:trim');
  }
  trimWorkingSets();
}

/**
 * Releases unused renderer cache & OS working set while minimised, in the tray, or during Eco idle windows,
 * keeping playback uninterrupted.
 */
export function releaseMemoryWhileHidden(window: BrowserWindow, isEcoEnabled: () => boolean = () => true): void {
  let periodicTimer: ReturnType<typeof setInterval> | undefined;
  let blurTimer: ReturnType<typeof setTimeout> | undefined;
  let hidden = false;

  const stopPeriodic = () => {
    if (periodicTimer) {
      clearInterval(periodicTimer);
      periodicTimer = undefined;
    }
  };

  const away = () => {
    hidden = true;
    window.webContents.setBackgroundThrottling(true);
    trimAppMemory(window);
    if (!periodicTimer && isEcoEnabled()) {
      periodicTimer = setInterval(() => {
        if (hidden && isEcoEnabled()) trimAppMemory(window);
      }, 120_000);
    }
  };

  const back = () => {
    hidden = false;
    stopPeriodic();
    if (blurTimer) {
      clearTimeout(blurTimer);
      blurTimer = undefined;
    }
    window.webContents.setBackgroundThrottling(false);
  };

  window.on('minimize', away);
  window.on('hide', away);
  window.on('restore', back);
  window.on('show', back);
  window.on('blur', () => {
    if (!isEcoEnabled() || hidden) return;
    if (blurTimer) clearTimeout(blurTimer);
    blurTimer = setTimeout(() => {
      blurTimer = undefined;
      if (isEcoEnabled()) trimAppMemory(window);
    }, 35_000);
  });
  window.on('focus', () => {
    if (blurTimer) {
      clearTimeout(blurTimer);
      blurTimer = undefined;
    }
  });
  window.on('closed', () => {
    stopPeriodic();
    if (blurTimer) clearTimeout(blurTimer);
  });
}

function trimWorkingSets(): void {
  if (process.platform !== 'win32') return;
  const pids = app.getAppMetrics().map(({ pid }) => pid);
  if (pids.length === 0) return;
  const script = `foreach ($id in ${pids.join(',')}) { $p = Get-Process -Id $id -ErrorAction SilentlyContinue; if ($p) { $p.MaxWorkingSet = $p.MaxWorkingSet } }`;
  const powershell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  execFile(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true }, (error) => {
    if (error) console.warn('BitChord: trimming memory failed', error);
  });
}
