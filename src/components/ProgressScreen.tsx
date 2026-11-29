import React from 'react';
import { ArrowLeft, Star, Target, Trophy, Flame } from 'lucide-react';
import { WORLD_LIST } from '../levels/worlds';
import { SaveData } from '../types/game';

interface ProgressScreenProps {
  save: SaveData;
  onBack: () => void;
}

export const ProgressScreen: React.FC<ProgressScreenProps> = ({ save, onBack }) => {
  const completedCount = Object.values(save.levels).filter((l) => l.completed).length;
  const totalStars = Object.values(save.levels).reduce((acc, l) => acc + l.stars, 0);
  const accuracy =
    save.stats.totalShots > 0
      ? Math.round((save.stats.totalHits / save.stats.totalShots) * 100)
      : 0;

  return (
    <div className="h-full w-full overflow-y-auto bg-gradient-to-b from-emerald-900 via-teal-950 to-slate-950 p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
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
            <h1 className="font-display text-2xl font-bold">Player Career &amp; Progress</h1>
            <p className="text-xs font-bold text-brand-muted">Tera poora hisaab-kitaab yahan hai!</p>
          </div>
          <div className="w-20" />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="arcade-card p-4 text-center">
            <Trophy className="w-6 h-6 mx-auto text-amber-500 mb-1" />
            <div className="font-display text-2xl font-bold">{completedCount}/100</div>
            <div className="text-xs font-bold text-brand-muted">Levels Cleared</div>
          </div>
          <div className="arcade-card p-4 text-center">
            <Star className="w-6 h-6 mx-auto text-amber-500 mb-1" />
            <div className="font-display text-2xl font-bold">{totalStars}/300</div>
            <div className="text-xs font-bold text-brand-muted">Total Stars</div>
          </div>
          <div className="arcade-card p-4 text-center">
            <Target className="w-6 h-6 mx-auto text-sky-500 mb-1" />
            <div className="font-display text-2xl font-bold">{accuracy}%</div>
            <div className="text-xs font-bold text-brand-muted">Hit Accuracy</div>
          </div>
          <div className="arcade-card p-4 text-center">
            <Flame className="w-6 h-6 mx-auto text-rose-500 mb-1" />
            <div className="font-display text-2xl font-bold">{save.stats.bestConsecutiveHits}</div>
            <div className="text-xs font-bold text-brand-muted">Best Hit Streak</div>
          </div>
        </div>

        <div className="arcade-card p-5 space-y-3">
          <h2 className="font-display text-xl font-bold">World Breakdown</h2>
          <div className="space-y-2.5">
            {WORLD_LIST.map((world) => {
              const start = (world.id - 1) * 10 + 1;
              const end = world.id * 10;
              let cleared = 0;
              let stars = 0;
              for (let id = start; id <= end; id++) {
                const p = save.levels[id];
                if (p?.completed) cleared++;
                if (p?.stars) stars += p.stars;
              }
              return (
                <div key={world.id} className="bg-white rounded-xl border-2 border-brand-ink p-3">
                  <div className="flex items-center justify-between text-sm font-bold mb-1">
                    <span>
                      World {world.id}: {world.name}
                    </span>
                    <span>
                      {cleared}/10 Cleared • {stars}/30 ⭐
                    </span>
                  </div>
                  <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden border border-brand-ink">
                    <div
                      className="h-full bg-brand-primary transition-all"
                      style={{ width: `${(cleared / 10) * 100}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="arcade-card p-5 grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm font-bold pb-6">
          <div className="bg-white p-3 rounded-xl border-2 border-brand-ink">
            Total Score: <span className="text-amber-600">{save.stats.totalScore}</span>
          </div>
          <div className="bg-white p-3 rounded-xl border-2 border-brand-ink">
            Bullseyes: <span className="text-emerald-600">{save.stats.totalBullseyes}</span>
          </div>
          <div className="bg-white p-3 rounded-xl border-2 border-brand-ink">
            Secrets Found: <span className="text-purple-600">{save.stats.secretsFound}</span>
          </div>
          <div className="bg-white p-3 rounded-xl border-2 border-brand-ink">
            Trick Rings: <span className="text-sky-600">{save.stats.ringsPassed}</span>
          </div>
          <div className="bg-white p-3 rounded-xl border-2 border-brand-ink">
            Endless Best Wave: <span className="text-rose-600">{save.stats.endlessBestWave}</span>
          </div>
          <div className="bg-white p-3 rounded-xl border-2 border-brand-ink">
            Speedrun 5-Lvl Best:{' '}
            <span className="text-indigo-600">
              {save.stats.speedrunBestMs ? `${(save.stats.speedrunBestMs / 1000).toFixed(1)}s` : '—'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
