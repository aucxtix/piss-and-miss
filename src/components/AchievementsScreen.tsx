import React from 'react';
import { ArrowLeft, Award, Check, Sparkles } from 'lucide-react';
import { ACHIEVEMENTS, COSMETICS } from '../systems/achievements';
import { SaveData } from '../types/game';

interface AchievementsScreenProps {
  save: SaveData;
  onSelectCosmetic: (id: string) => void;
  onBack: () => void;
}

export const AchievementsScreen: React.FC<AchievementsScreenProps> = ({
  save,
  onSelectCosmetic,
  onBack,
}) => {
  return (
    <div className="h-full w-full overflow-y-auto bg-gradient-to-b from-sky-900 via-indigo-950 to-slate-950 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="arcade-btn bg-white text-brand-ink px-4 py-2 flex items-center gap-2"
          >
            <ArrowLeft className="w-5 h-5" />
            Back
          </button>
          <div className="arcade-card px-5 py-2 text-center">
            <h1 className="font-display text-2xl font-bold">Achievements &amp; Free Cosmetics</h1>
            <p className="text-xs font-bold text-brand-muted">
              Zero Pay-to-Win — Sirf Skill Se Unlock Hoga!
            </p>
          </div>
          <div className="arcade-card px-4 py-2 font-display font-bold">
            {save.achievements.length} / {ACHIEVEMENTS.length}
          </div>
        </div>

        {/* Cosmetics Wardrobe */}
        <div className="arcade-card p-5">
          <h2 className="font-display text-xl font-bold mb-3 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500" />
            Chintu Wardrobe (Unlock via Gameplay!)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {COSMETICS.map((cos) => {
              const unlocked = save.unlockedCosmetics.includes(cos.id);
              const selected = save.selectedCosmetic === cos.id;
              return (
                <button
                  key={cos.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => onSelectCosmetic(cos.id)}
                  className={`text-left p-3.5 rounded-2xl border-2 border-brand-ink transition ${
                    selected
                      ? 'bg-amber-200 shadow-[0_3px_0_#1e1b2e]'
                      : unlocked
                      ? 'bg-white hover:bg-amber-50'
                      : 'bg-slate-200 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-display font-bold">{cos.name}</span>
                    <div className="flex items-center gap-1">
                      <span
                        className="w-4 h-4 rounded-full border border-black"
                        style={{ backgroundColor: cos.shirtColor }}
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-black"
                        style={{ backgroundColor: cos.streamColor }}
                      />
                      {selected && <Check className="w-4 h-4 text-emerald-700 ml-1" />}
                    </div>
                  </div>
                  <p className="text-xs text-brand-muted font-semibold">{cos.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Achievements List */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-8">
          {ACHIEVEMENTS.map((ach) => {
            const earned = save.achievements.includes(ach.id);
            return (
              <div
                key={ach.id}
                className={`arcade-card p-4 flex items-start gap-3 ${
                  earned ? 'bg-amber-50' : 'bg-white/80 opacity-75'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-xl border-2 border-brand-ink flex items-center justify-center shrink-0 ${
                    earned ? 'bg-brand-primary' : 'bg-slate-200'
                  }`}
                >
                  <Award className={`w-6 h-6 ${earned ? 'text-brand-ink' : 'text-slate-500'}`} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display font-bold">{ach.title}</h3>
                    {earned && (
                      <span className="text-[11px] bg-emerald-500 text-white font-bold px-2 py-0.5 rounded-full">
                        UNLOCKED
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-brand-muted font-semibold mt-0.5">{ach.description}</p>
                  <p className="text-xs italic text-purple-800 font-bold mt-1">“{ach.hinglishQuote}”</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
