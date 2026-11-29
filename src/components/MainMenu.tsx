import React from 'react';
import {
  Play,
  Map,
  Trophy,
  BarChart3,
  Settings,
  Zap,
  Flame,
  Calendar,
  Crosshair,
  ShieldCheck,
} from 'lucide-react';
import { GameMode, SaveData } from '../types/game';

interface MainMenuProps {
  save: SaveData;
  onPlayContinue: () => void;
  onOpenWorlds: () => void;
  onStartMode: (mode: GameMode) => void;
  onOpenAchievements: () => void;
  onOpenProgress: () => void;
  onOpenSettings: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  save,
  onPlayContinue,
  onOpenWorlds,
  onStartMode,
  onOpenAchievements,
  onOpenProgress,
  onOpenSettings,
}) => {
  const totalStars = Object.values(save.levels).reduce((acc, l) => acc + l.stars, 0);

  return (
    <div className="h-full w-full overflow-y-auto bg-gradient-to-br from-sky-400 via-cyan-300 to-amber-200 flex flex-col items-center justify-start sm:justify-center p-3 sm:p-6 relative">
      {/* Decorative cartoon clouds */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden opacity-40">
        <div className="absolute top-10 left-10 w-36 h-12 bg-white rounded-full blur-[1px]" />
        <div className="absolute top-24 right-16 w-48 h-14 bg-white rounded-full blur-[1px]" />
      </div>

      <div className="relative z-10 w-full max-w-4xl space-y-5">
        {/* Hero Title Card */}
        <div className="arcade-card p-6 md:p-8 text-center relative overflow-hidden">
          <div className="inline-flex items-center gap-1.5 bg-emerald-100 border-2 border-brand-ink px-3 py-1 rounded-full text-xs font-extrabold text-emerald-900 mb-3">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            100% FREE ARCADE • NO COINS • NO PAY-TO-WIN
          </div>

          <h1 className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-brand-ink drop-shadow-[0_3px_0_#ffbe0b]">
            PISS &amp; MISS
          </h1>
          <p className="font-display text-lg sm:text-xl font-bold text-purple-800 mt-1">
            “Aim Lagao, Pressure Sambhalo, Balti Bhar Do!”
          </p>
          <p className="text-sm text-brand-muted font-bold mt-2 max-w-xl mx-auto">
            100 physics-packed comedy levels across 10 wild worlds — wind, rotating cranes, gravity flips,
            ghost replays &amp; full Hinglish commentary!
          </p>

          {/* Primary CTAs */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              data-testid="menu-play-btn"
              onClick={onPlayContinue}
              className="arcade-btn bg-brand-primary hover:bg-amber-300 text-brand-ink px-8 py-4 text-xl flex items-center gap-2.5"
            >
              <Play className="w-6 h-6 fill-current" />
              {save.unlockedLevel > 1 ? `Play Level ${save.unlockedLevel}` : 'Chalo Shuru Karein! (Lvl 1)'}
            </button>

            <button
              type="button"
              data-testid="menu-worlds-btn"
              onClick={onOpenWorlds}
              className="arcade-btn bg-brand-accent hover:bg-sky-400 text-white px-6 py-4 text-lg flex items-center gap-2"
            >
              <Map className="w-5 h-5" />
              10 Worlds ({totalStars}/300 ⭐)
            </button>
          </div>
        </div>

        {/* Extra Arcade Modes */}
        <div className="arcade-card p-5">
          <h2 className="font-display text-lg font-bold mb-3">Bonus Arcade Modes (Seeded &amp; Skill-Based)</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <button
              type="button"
              data-testid="mode-speedrun-btn"
              onClick={() => onStartMode('speedrun')}
              className="arcade-btn bg-amber-100 hover:bg-amber-200 p-3 text-left"
            >
              <div className="flex items-center gap-1.5 font-bold text-amber-800">
                <Zap className="w-4 h-4" />
                Speedrun 5
              </div>
              <p className="text-[11px] font-sans font-bold text-brand-muted mt-1">
                Clear 5 levels as fast as possible!
              </p>
            </button>

            <button
              type="button"
              data-testid="mode-endless-btn"
              onClick={() => onStartMode('endless')}
              className="arcade-btn bg-rose-100 hover:bg-rose-200 p-3 text-left"
            >
              <div className="flex items-center gap-1.5 font-bold text-rose-800">
                <Flame className="w-4 h-4" />
                Endless Chaos
              </div>
              <p className="text-[11px] font-sans font-bold text-brand-muted mt-1">
                Best Wave: {save.stats.endlessBestWave || 0}
              </p>
            </button>

            <button
              type="button"
              data-testid="mode-daily-btn"
              onClick={() => onStartMode('daily')}
              className="arcade-btn bg-sky-100 hover:bg-sky-200 p-3 text-left"
            >
              <div className="flex items-center gap-1.5 font-bold text-sky-800">
                <Calendar className="w-4 h-4" />
                Daily Challenge
              </div>
              <p className="text-[11px] font-sans font-bold text-brand-muted mt-1">
                Aaj ka unique seeded puzzle!
              </p>
            </button>

            <button
              type="button"
              data-testid="mode-precision-btn"
              onClick={() => onStartMode('precision')}
              className="arcade-btn bg-purple-100 hover:bg-purple-200 p-3 text-left"
            >
              <div className="flex items-center gap-1.5 font-bold text-purple-800">
                <Crosshair className="w-4 h-4" />
                Precision 2-Shot
              </div>
              <p className="text-[11px] font-sans font-bold text-brand-muted mt-1">
                Only 2 shots max. Pure sniper!
              </p>
            </button>
          </div>
        </div>

        {/* Bottom Navigation Row */}
        <div className="grid grid-cols-3 gap-3">
          <button
            type="button"
            data-testid="menu-achievements-btn"
            onClick={onOpenAchievements}
            className="arcade-btn bg-white hover:bg-amber-50 py-3 px-4 flex items-center justify-center gap-2 text-sm md:text-base"
          >
            <Trophy className="w-5 h-5 text-amber-500" />
            Achievements ({save.achievements.length})
          </button>

          <button
            type="button"
            data-testid="menu-progress-btn"
            onClick={onOpenProgress}
            className="arcade-btn bg-white hover:bg-emerald-50 py-3 px-4 flex items-center justify-center gap-2 text-sm md:text-base"
          >
            <BarChart3 className="w-5 h-5 text-emerald-600" />
            Stats &amp; Map
          </button>

          <button
            type="button"
            data-testid="menu-settings-btn"
            onClick={onOpenSettings}
            className="arcade-btn bg-white hover:bg-sky-50 py-3 px-4 flex items-center justify-center gap-2 text-sm md:text-base"
          >
            <Settings className="w-5 h-5 text-sky-600" />
            Settings
          </button>
        </div>
      </div>
    </div>
  );
};
