import { Keyboard } from 'lucide-react';
import { Dialog, DialogButton } from '@/components/Dialog';
import { config } from '@/config';
import { useUi } from '@/state/ui';

const SHORTCUTS: readonly [keys: string, action: string][] = [
  ['Space', 'Play / Pause'],
  ['← / →', 'Seek backward / forward'],
  ['Ctrl + ← / →', 'Previous / Next track'],
  ['↑ / ↓', 'Volume up / down'],
  ['M', 'Mute / Unmute'],
  ['Ctrl + F or /', 'Focus Search'],
  ['F', 'Toggle Full-Screen Player'],
  ['L', 'Toggle Lyrics panel'],
  ['Ctrl + \\', 'Collapse / Expand Sidebar'],
  ...(config.desktop ? [['Ctrl + Shift + M', 'Toggle Mini Player Window'] as [string, string]] : []),
  ['Esc', 'Close player / panel / dialog'],
  ['?', 'Open this shortcuts reference'],
];

export function ShortcutsDialog() {
  const open = useUi((s) => s.shortcutsOpen);
  const setOpen = useUi((s) => s.setShortcutsOpen);
  if (!open) return null;

  return (
    <Dialog
      title="Keyboard Shortcuts"
      description="Quick controls across BitChord for PC. Hardware media keys also work in the background."
      onClose={() => setOpen(false)}
      actions={
        <DialogButton tone="primary" onClick={() => setOpen(false)} autoFocus>
          Done
        </DialogButton>
      }
    >
      <div className="flex max-h-[58vh] flex-col divide-y divide-divider overflow-y-auto rounded-[10px] bg-quinary px-3">
        {SHORTCUTS.map(([keys, action]) => (
          <div key={keys} className="flex items-center justify-between gap-4 py-2">
            <span className="flex items-center gap-2 type-subhead text-primary">
              <Keyboard size={13} className="text-tertiary" />
              {action}
            </span>
            <kbd className="rounded-[6px] border border-divider bg-elevated px-2 py-0.5 text-[11px] font-semibold text-secondary">
              {keys}
            </kbd>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
