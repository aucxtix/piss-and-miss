import React from 'react';
import { Volume2, VolumeX, X, RotateCcw } from 'lucide-react';
import { GameSettings } from '../types/game';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onResetProgress?: () => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onChange,
  onResetProgress,
  onClose,
}) => {
  const update = (patch: Partial<GameSettings>) => {
    onChange({ ...settings, ...patch });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <div className="arcade-card w-full max-w-md p-6 text-brand-ink">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-display text-2xl font-bold">Settings — Awaaz &amp; Control</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="arcade-btn bg-white p-2"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white p-3 rounded-xl border-2 border-brand-ink">
            <span className="font-bold flex items-center gap-2">
              {settings.muted ? <VolumeX className="w-5 h-5 text-brand-danger" /> : <Volume2 className="w-5 h-5 text-brand-accent" />}
              Sound Mute
            </span>
            <button
              type="button"
              data-testid="settings-mute-toggle"
              onClick={() => update({ muted: !settings.muted })}
              className={`arcade-btn px-4 py-1.5 text-sm ${
                settings.muted ? 'bg-brand-danger text-white' : 'bg-brand-success text-white'
              }`}
            >
              {settings.muted ? 'Muted' : 'Sound ON'}
            </button>
          </div>

          <label className="block bg-white p-3 rounded-xl border-2 border-brand-ink">
            <div className="flex justify-between font-bold text-sm mb-1">
              <span>Master Volume</span>
              <span>{Math.round(settings.masterVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => update({ masterVolume: parseFloat(e.target.value) })}
              className="w-full accent-amber-500"
            />
          </label>

          <label className="block bg-white p-3 rounded-xl border-2 border-brand-ink">
            <div className="flex justify-between font-bold text-sm mb-1">
              <span>SFX Volume</span>
              <span>{Math.round(settings.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => update({ sfxVolume: parseFloat(e.target.value) })}
              className="w-full accent-sky-500"
            />
          </label>

          <label className="block bg-white p-3 rounded-xl border-2 border-brand-ink">
            <div className="flex justify-between font-bold text-sm mb-1">
              <span>Hinglish Voice Commentary</span>
              <span>{Math.round(settings.voiceVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.voiceVolume}
              onChange={(e) => update({ voiceVolume: parseFloat(e.target.value) })}
              className="w-full accent-purple-500"
            />
          </label>

          <div className="grid grid-cols-1 gap-2">
            <label className="flex items-center justify-between bg-white p-3 rounded-xl border-2 border-brand-ink cursor-pointer">
              <span className="font-bold text-sm">Voice Subtitles (Hinglish Captions)</span>
              <input
                type="checkbox"
                checked={settings.subtitlesEnabled}
                onChange={(e) => update({ subtitlesEnabled: e.target.checked })}
                className="w-5 h-5 accent-amber-500"
              />
            </label>

            <label className="flex items-center justify-between bg-white p-3 rounded-xl border-2 border-brand-ink cursor-pointer">
              <span className="font-bold text-sm">Short Aim Preview Arc</span>
              <input
                type="checkbox"
                checked={settings.showTrajectoryHint}
                onChange={(e) => update({ showTrajectoryHint: e.target.checked })}
                className="w-5 h-5 accent-amber-500"
              />
            </label>

            <label className="flex items-center justify-between bg-white p-3 rounded-xl border-2 border-brand-ink cursor-pointer">
              <span className="font-bold text-sm">Reduced Motion</span>
              <input
                type="checkbox"
                checked={settings.reducedMotion}
                onChange={(e) => update({ reducedMotion: e.target.checked })}
                className="w-5 h-5 accent-amber-500"
              />
            </label>
          </div>

          {onResetProgress && (
            <button
              type="button"
              onClick={onResetProgress}
              className="arcade-btn w-full bg-rose-100 text-rose-700 py-2.5 px-4 text-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Local Progress
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
