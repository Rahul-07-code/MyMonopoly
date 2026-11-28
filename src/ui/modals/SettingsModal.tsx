import { Keyboard, Volume2, VolumeX } from 'lucide-react';
import type { BotSpeed } from '../../engine/types';
import { t } from '../../services/strings';
import { useUiStore } from '../../store/uiStore';
import { ModalShell } from './ModalShell';

export function SettingsModal() {
  const activeModal = useUiStore((s) => s.activeModal);
  const closeModal = useUiStore((s) => s.closeModal);
  const settings = useUiStore((s) => s.settings);
  const updateSettings = useUiStore((s) => s.updateSettings);

  if (activeModal !== 'settings') return null;

  return (
    <ModalShell
      title={t('modal.settings.title')}
      subtitle="Audio, display accessibility, and keyboard shortcuts"
      onClose={closeModal}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4 text-xs">
        <section className="space-y-3 rounded-xl bg-stone-50 p-4">
          <div className="flex items-center justify-between">
            <span className="font-bold uppercase tracking-wider text-stone-500">Audio</span>
            <button
              type="button"
              onClick={() => updateSettings({ muted: !settings.muted })}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                settings.muted
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-100'
              }`}
            >
              {settings.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>{settings.muted ? 'Muted' : 'Sound On'}</span>
            </button>
          </div>

          {(
            [
              { key: 'masterVolume', label: 'Master Volume' },
              { key: 'sfxVolume', label: 'SFX Volume' },
              { key: 'musicVolume', label: 'Ambient Volume' },
            ] as const
          ).map((row) => (
            <label key={row.key} className="flex items-center justify-between gap-3">
              <span className="w-28 text-stone-700">{row.label}</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings[row.key]}
                onChange={(e) => updateSettings({ [row.key]: Number(e.target.value) })}
                className="flex-1 accent-emerald-600"
              />
              <span className="w-10 text-right tabular-nums text-stone-500">
                {Math.round(settings[row.key] * 100)}%
              </span>
            </label>
          ))}

          <label className="flex items-center justify-between pt-1">
            <span className="text-stone-700">Synthesized Ambient Soundscape</span>
            <input
              type="checkbox"
              checked={settings.ambientMusic}
              onChange={(e) => updateSettings({ ambientMusic: e.target.checked })}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>
        </section>

        <section className="space-y-3 rounded-xl bg-stone-50 p-4">
          <div className="font-bold uppercase tracking-wider text-stone-500">
            Display &amp; Accessibility
          </div>

          <label className="flex items-center justify-between">
            <span className="text-stone-700">Reduced Motion</span>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(e) => updateSettings({ reducedMotion: e.target.checked })}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>

          <label className="flex items-center justify-between">
            <span className="text-stone-700">High Contrast Mode</span>
            <input
              type="checkbox"
              checked={settings.highContrast}
              onChange={(e) => updateSettings({ highContrast: e.target.checked })}
              className="h-4 w-4 accent-emerald-600"
            />
          </label>

          <label className="flex items-center justify-between gap-3 pt-1">
            <span className="w-28 text-stone-700">UI Scale</span>
            <input
              type="range"
              min={90}
              max={120}
              step={5}
              value={settings.uiScale}
              onChange={(e) => updateSettings({ uiScale: Number(e.target.value) })}
              className="flex-1 accent-emerald-600"
            />
            <span className="w-10 text-right tabular-nums text-stone-500">
              {settings.uiScale}%
            </span>
          </label>

          <div className="flex items-center justify-between pt-1">
            <span className="text-stone-700">Solo Bot Speed</span>
            <div className="flex gap-1">
              {(['normal', 'fast', 'instant'] as BotSpeed[]).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => updateSettings({ botSpeed: spd })}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold capitalize ${
                    settings.botSpeed === spd
                      ? 'bg-stone-900 text-white'
                      : 'bg-white border border-stone-200 text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {spd}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="rounded-xl bg-stone-50 p-4">
          <div className="mb-2.5 flex items-center gap-1.5 font-bold uppercase tracking-wider text-stone-500">
            <Keyboard className="h-3.5 w-3.5 text-stone-600" />
            <span>Keyboard Shortcuts</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px] text-stone-700">
            {[
              ['Space', 'Roll Dice / Skip Anim'],
              ['B', 'Buy Property'],
              ['D', 'Decline / Auction'],
              ['E', 'End Turn'],
              ['M', 'Manage Properties'],
              ['T', 'Open Trade'],
              ['Esc', 'Close Dialog'],
            ].map(([k, desc]) => (
              <div key={k} className="flex items-center justify-between rounded-lg bg-white border border-stone-200/70 px-2.5 py-1.5">
                <kbd className="rounded bg-stone-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-stone-800">
                  {k}
                </kbd>
                <span>{desc}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </ModalShell>
  );
}
