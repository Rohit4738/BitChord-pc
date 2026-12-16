import { globalShortcut, type BrowserWindow } from 'electron';

export type MediaKeyAction = 'togglePlay' | 'next' | 'previous' | 'stop';

const SHORTCUTS: readonly [accelerator: string, action: MediaKeyAction][] = [
  ['MediaPlayPause', 'togglePlay'],
  ['MediaNextTrack', 'next'],
  ['MediaPreviousTrack', 'previous'],
  ['MediaStop', 'stop'],
];

/**
 * Registers OS-wide hardware media keys so play/pause/skip work when
 * BitChord is minimized or in the system tray. Safe if the OS or another
 * app holds a key: globalShortcut.register simply returns false.
 */
export class MediaKeysController {
  private enabled = true;
  private getWindow: () => BrowserWindow | null;

  constructor(getWindow: () => BrowserWindow | null, enabled = true) {
    this.getWindow = getWindow;
    this.setEnabled(enabled);
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.unregister();
    if (!this.enabled) return;
    for (const [accelerator, action] of SHORTCUTS) {
      try {
        globalShortcut.register(accelerator, () => {
          const win = this.getWindow();
          if (!win || win.isDestroyed()) return;
          win.webContents.send('bitchord-playback:thumbar-action', action);
        });
      } catch {
        // Ignore unsupported accelerators on minimal Linux environments.
      }
    }
  }

  unregister(): void {
    for (const [accelerator] of SHORTCUTS) {
      try {
        if (globalShortcut.isRegistered(accelerator)) globalShortcut.unregister(accelerator);
      } catch {
        // Best-effort cleanup on shutdown.
      }
    }
  }
}
