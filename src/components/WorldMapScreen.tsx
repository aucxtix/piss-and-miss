import React from 'react';
import { ArrowLeft, Lock, Star } from 'lucide-react';
import { WORLD_LIST } from '../levels/worlds';
import { SaveData, WorldId } from '../types/game';

interface WorldMapScreenProps {
  save: SaveData;
  onSelectWorld: (worldId: WorldId) => void;
  onBack: () => void;
}

export const WorldMapScreen: React.FC<WorldMapScreenProps> = ({
  save,
  onSelectWorld,
  onBack,
}) => {
  return (
    <div className="h-full w-full overflow-y-auto bg-gradient-to-b from-indigo-900 via-slate-900 to-slate-950 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="arcade-btn bg-white text-brand-ink px-4 py-2 flex items-center gap-2"
          >
            <ArrowLeft className="w-5 h-5" />
            Main Menu
          </button>
          <div className="arcade-card px-5 py-2 text-center">
            <h1 className="font-display text-2xl font-bold">10-World Campaign Map</h1>
            <p className="text-xs font-bold text-brand-muted">Levels 1–100 • Har World Mein Naya Tamasha!</p>
          </div>
          <div className="w-24" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-8">
          {WORLD_LIST.map((world) => {
            const firstId = (world.id - 1) * 10 + 1;
            const lastId = world.id * 10;
            const unlocked = save.unlockedLevel >= firstId;

            let stars = 0;
            let cleared = 0;
            for (let id = firstId; id <= lastId; id++) {
              const p = save.levels[id];
              if (p?.completed) cleared++;
              if (p?.stars) stars += p.stars;
            }

            return (
              <button
                key={world.id}
                type="button"
                data-testid={`world-card-${world.id}`}
                disabled={!unlocked}
                onClick={() => onSelectWorld(world.id)}
                className={`arcade-card p-5 text-left transition ${
                  unlocked
                    ? 'hover:-translate-y-1 hover:bg-amber-50 cursor-pointer'
                    : 'opacity-65 cursor-not-allowed bg-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-purple-700">
                      World {world.id} • Levels {firstId}–{lastId}
                    </div>
                    <h2 className="font-display text-2xl font-bold mt-0.5 flex items-center gap-2">
                      <span>{world.badgeIcon}</span>
                      <span>{world.name}</span>
                    </h2>
                    <p className="text-xs font-extrabold text-amber-700 mt-0.5">
                      “{world.hinglishTag}”
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    {unlocked ? (
                      <div className="inline-flex items-center gap-1 bg-amber-200 border-2 border-brand-ink px-2.5 py-1 rounded-xl font-display font-bold text-sm">
                        <Star className="w-4 h-4 fill-amber-500 text-amber-600" />
                        {stars}/30
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1 bg-slate-300 border-2 border-brand-ink px-2.5 py-1 rounded-xl font-bold text-xs">
                        <Lock className="w-3.5 h-3.5" />
                        Locked
                      </div>
                    )}
                    <div className="text-xs font-bold text-brand-muted mt-1">{cleared}/10 Clear</div>
                  </div>
                </div>
                <p className="text-xs font-semibold text-brand-muted mt-3">{world.description}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
