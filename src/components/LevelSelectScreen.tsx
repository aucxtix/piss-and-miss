import React from 'react';
import { ArrowLeft, Lock, Star, Sparkles } from 'lucide-react';
import { getLevelsByWorld } from '../levels/campaign';
import { WORLD_THEMES } from '../levels/worlds';
import { SaveData, WorldId } from '../types/game';

interface LevelSelectScreenProps {
  worldId: WorldId;
  save: SaveData;
  onSelectLevel: (levelId: number) => void;
  onBack: () => void;
}

export const LevelSelectScreen: React.FC<LevelSelectScreenProps> = ({
  worldId,
  save,
  onSelectLevel,
  onBack,
}) => {
  const theme = WORLD_THEMES[worldId];
  const levels = getLevelsByWorld(worldId);

  return (
    <div className="h-full w-full overflow-y-auto bg-gradient-to-b from-slate-900 to-indigo-950 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="arcade-btn bg-white text-brand-ink px-4 py-2 flex items-center gap-2"
          >
            <ArrowLeft className="w-5 h-5" />
            Worlds
          </button>
          <div className="arcade-card px-5 py-2 text-center">
            <h1 className="font-display text-2xl font-bold">
              {theme.badgeIcon} World {worldId}: {theme.name}
            </h1>
            <p className="text-xs font-bold text-purple-700">“{theme.hinglishTag}”</p>
          </div>
          <div className="w-24" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pb-8">
          {levels.map((lvl) => {
            const prog = save.levels[lvl.id];
            const unlocked = lvl.id <= save.unlockedLevel;
            const stars = prog?.stars ?? 0;

            return (
              <button
                key={lvl.id}
                type="button"
                data-testid={`level-card-${lvl.id}`}
                disabled={!unlocked}
                onClick={() => onSelectLevel(lvl.id)}
                className={`arcade-card p-4 text-left flex flex-col justify-between transition ${
                  unlocked
                    ? 'hover:-translate-y-1 hover:bg-amber-50 cursor-pointer'
                    : 'opacity-55 cursor-not-allowed bg-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-xl font-extrabold">#{lvl.id}</span>
                    {unlocked ? (
                      <span className="text-[11px] font-bold bg-sky-100 border border-brand-ink px-2 py-0.5 rounded-full">
                        {lvl.specialMechanicTag}
                      </span>
                    ) : (
                      <Lock className="w-4 h-4 text-slate-600" />
                    )}
                  </div>
                  <h3 className="font-display font-bold text-sm mt-2 line-clamp-2">{lvl.title}</h3>
                </div>

                <div className="mt-4 pt-2 border-t border-brand-ink/15 flex items-center justify-between">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3].map((n) => (
                      <Star
                        key={n}
                        className={`w-4 h-4 ${
                          n <= stars ? 'fill-amber-400 text-amber-600' : 'text-slate-300'
                        }`}
                      />
                    ))}
                  </div>
                  {prog?.secretFound && (
                    <span title="Secret Target Found!">
                      <Sparkles className="w-4 h-4 text-purple-600" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
