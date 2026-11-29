import React, { useEffect, useRef, useState } from 'react';
import {
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Wind,
  Star,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Droplets,
  Home,
  Settings,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';
import { audioManager, SubtitleEvent } from '../audio/audioManager';
import { gameBridge, SceneSnapshot } from '../game/GameBridge';
import { AchievementDef, GameMode, GameSettings, LevelConfig, SaveData, ShotResult } from '../types/game';
import { PhaserCanvas } from './PhaserCanvas';

interface GameViewProps {
  level: LevelConfig;
  mode: GameMode;
  modeLabel?: string;
  save: SaveData;
  onUpdateSettings: (next: GameSettings) => void;
  onOpenSettings: () => void;
  onLevelComplete: (
    level: LevelConfig,
    shot: ShotResult,
    stars: 1 | 2 | 3,
    shotsUsed: number,
    totalScore: number
  ) => AchievementDef[];
  onNextLevel: () => void;
  onExitToMenu: () => void;
}

export const GameView: React.FC<GameViewProps> = ({
  level,
  mode,
  modeLabel,
  save,
  onUpdateSettings,
  onOpenSettings,
  onLevelComplete,
  onNextLevel,
  onExitToMenu,
}) => {
  const [snap, setSnap] = useState<SceneSnapshot>({
    angleDeg: 42,
    pressure: 50,
    isCharging: false,
    isShooting: false,
    shotsUsed: 0,
    shotsRemaining: level.maxShots,
    totalScore: 0,
    expression: 'aiming',
    activeChaosBanner: null,
  });
  const [paused, setPaused] = useState(false);
  const [subtitle, setSubtitle] = useState<SubtitleEvent | null>(null);
  const [completionState, setCompletionState] = useState<{
    result: ShotResult;
    stars: 1 | 2 | 3;
    shotsUsed: number;
    totalScore: number;
    unlockedAchievements: AchievementDef[];
  } | null>(null);
  const [failedState, setFailedState] = useState<{ shotsUsed: number } | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);
  const holdAimIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopHoldAim = () => {
    if (holdAimIntervalRef.current) {
      clearInterval(holdAimIntervalRef.current);
      holdAimIntervalRef.current = null;
    }
  };

  const startHoldAim = (stepDeg: number) => {
    stopHoldAim();
    gameBridge.nudgeAim(stepDeg);
    holdAimIntervalRef.current = setInterval(() => {
      gameBridge.nudgeAim(stepDeg);
    }, 50);
  };

  useEffect(() => {
    return () => stopHoldAim();
  }, []);

  useEffect(() => {
    const unsub = audioManager.subscribeSubtitles(setSubtitle);
    return unsub;
  }, []);

  useEffect(() => {
    setCompletionState(null);
    setFailedState(null);
    setPaused(false);
    const prog = save.levels[level.id];
    gameBridge.loadLevel(level, [], prog?.bestGhost ?? []);

    if (level.difficulty >= 4) {
      audioManager.triggerVoice('hardLevel', true);
    } else {
      audioManager.triggerVoice('welcome', true);
    }
  }, [level]);

  useEffect(() => {
    gameBridge.setCallbacks({
      onStateChange: (next) => setSnap(next),
      onShotComplete: (result, stars, shotsUsed, totalScore) => {
        const unlocked = onLevelComplete(level, result, stars, shotsUsed, totalScore);
        setCompletionState({
          result,
          stars,
          shotsUsed,
          totalScore,
          unlockedAchievements: unlocked,
        });
      },
      onLevelFail: (shotsUsed) => {
        setFailedState({ shotsUsed });
      },
      onChaosEvent: (warningText) => {
        setToastText(warningText);
        setTimeout(() => setToastText(null), 3200);
      },
      onTrickRing: () => {
        setToastText('Trick Ring +200!');
        setTimeout(() => setToastText(null), 1800);
      },
      onSecretFound: () => {
        setToastText('SECRET TARGET FOUND! +300');
        setTimeout(() => setToastText(null), 2600);
      },
      onSunExtinguished: () => {
        setToastText('🌙 SURAJ BUJHA DIYA! NIGHT MODE ON! +250');
        setTimeout(() => setToastText(null), 3200);
      },
    });
  }, [level, onLevelComplete]);

  // ESC pause & ENTER confirm modal shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (completionState || failedState) return;
        setPaused((prev) => {
          const next = !prev;
          gameBridge.setPaused(next);
          return next;
        });
      } else if (e.key === 'Enter') {
        if (completionState) {
          e.preventDefault();
          onNextLevel();
        } else if (failedState) {
          e.preventDefault();
          setFailedState(null);
          gameBridge.restartLevel();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [completionState, failedState, onNextLevel]);

  const handleRestart = () => {
    audioManager.playSfx('click');
    setPaused(false);
    setCompletionState(null);
    setFailedState(null);
    gameBridge.restartLevel();
  };

  const togglePause = () => {
    audioManager.playSfx('click');
    const next = !paused;
    setPaused(next);
    gameBridge.setPaused(next);
  };

  const toggleMute = () => {
    onUpdateSettings({ ...save.settings, muted: !save.settings.muted });
  };

  const windVal = snap.currentWindX ?? Math.round(level.physics.windX * 1.75);
  const gravRatio = (level.physics.gravity / 980).toFixed(1);

  return (
    <div className="relative w-full h-full bg-[#0f172a] overflow-hidden">
      {/* Full-Screen Phaser Canvas Area (fills 100% of screen on Desktop & Mobile, zero black bars!) */}
      <main className="absolute inset-0 z-0">
        <PhaserCanvas />
      </main>

      {/* Floating Top Gameplay HUD */}
      <header className="absolute top-0 inset-x-0 z-20 bg-[#fff9e6]/90 backdrop-blur-md border-b-3 border-brand-outline px-2.5 sm:px-4 py-1.5 flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <span className="arcade-btn bg-brand-primary px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-sm font-extrabold">
            {mode === 'campaign' ? `LVL ${level.id}/100` : modeLabel ?? mode.toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="font-display font-bold text-xs sm:text-base truncate max-w-[140px] sm:max-w-none" data-testid="hud-level-title">
              {level.title}
            </div>
            <div className="text-[11px] font-bold text-purple-800 truncate hidden sm:block">
              {level.subtitleHinglish}
            </div>
          </div>
        </div>

        {/* Environmental & Shots Pills */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <div
            className="bg-white border-2 border-brand-ink rounded-xl px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs font-extrabold flex items-center gap-1"
            title="Live Wind Acceleration"
          >
            <Wind className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-600" />
            <span data-testid="hud-wind">
              {Math.abs(windVal) < 5 ? 'Calm' : windVal > 0 ? `→ +${windVal}` : `← ${windVal}`}
            </span>
          </div>

          {level.physics.gravity !== 980 && (
            <div className="bg-purple-100 border-2 border-brand-ink rounded-xl px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs font-extrabold text-purple-900">
              {level.physics.gravity < 0 ? 'ULTA G!' : `G:${gravRatio}x`}
            </div>
          )}

          {level.physics.reversedControls && (
            <div className="bg-rose-100 border-2 border-brand-ink rounded-xl px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs font-extrabold text-rose-800 animate-pulse">
              REVERSED!
            </div>
          )}

          {snap.isNight && (
            <div
              data-testid="hud-night-badge"
              className="bg-indigo-950 text-amber-200 border-2 border-brand-ink rounded-xl px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs font-extrabold"
            >
              🌙 Night
            </div>
          )}

          <div className="bg-white border-2 border-brand-ink rounded-xl px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs font-extrabold flex items-center gap-1">
            <span>Shots:</span>
            <span data-testid="hud-shots-left" className="text-rose-600">
              {snap.shotsRemaining}/{level.maxShots}
            </span>
          </div>

          <div className="bg-amber-100 border-2 border-brand-ink rounded-xl px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs font-extrabold">
            <span className="hidden sm:inline">Score: </span>
            <span data-testid="hud-score">{snap.totalScore}</span>
          </div>

          <button
            type="button"
            data-testid="hud-mute-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              toggleMute();
            }}
            aria-label={save.settings.muted ? 'Unmute audio' : 'Mute audio'}
            className="arcade-btn bg-white p-1.5"
          >
            {save.settings.muted ? <VolumeX className="w-4 h-4 text-rose-600" /> : <Volume2 className="w-4 h-4 text-sky-600" />}
          </button>

          <button
            type="button"
            data-testid="hud-restart-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              handleRestart();
            }}
            aria-label="Restart level"
            title="Restart (R)"
            className="arcade-btn bg-white p-1.5"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-testid="hud-pause-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              togglePause();
            }}
            aria-label="Pause game"
            title="Pause (ESC)"
            className="arcade-btn bg-amber-300 p-1.5"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Chaos / Event Floating Alert */}
      {(snap.activeChaosBanner || toastText) && (
        <div className="pointer-events-none absolute top-24 sm:top-16 left-1/2 -translate-x-1/2 z-20 bg-rose-600 text-white border-3 border-brand-outline px-3 sm:px-4 py-1.5 sm:py-2 rounded-2xl shadow-lg font-display font-bold text-xs sm:text-sm flex items-center gap-2 animate-bounce max-w-[92%] text-center">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{snap.activeChaosBanner ?? toastText}</span>
        </div>
      )}

      {/* Hinglish Voice Subtitle Caption */}
      {subtitle && save.settings.subtitlesEnabled && (
        <div
          data-testid="voice-subtitle"
          className="pointer-events-none absolute top-24 sm:top-16 lg:top-auto lg:bottom-16 left-1/2 -translate-x-1/2 z-20 bg-brand-ink/90 text-amber-200 border-2 border-amber-400 px-3 sm:px-5 py-1 sm:py-1.5 rounded-full font-display font-bold text-xs sm:text-base shadow-xl max-w-[92%] text-center"
        >
          🎙️ “{subtitle.text}”
        </div>
      )}

      {/* Floating Bottom Interactive Controls — Ergonomic for BOTH Mobile Touch & Desktop */}
      <footer className="absolute bottom-0 inset-x-0 z-20 bg-[#fff9e6]/92 backdrop-blur-md border-t-3 border-brand-outline px-2.5 sm:px-4 py-1.5 sm:py-2 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
        {/* Mobile Touch Angle Slider (<768px) */}
        <div className="flex md:hidden items-center gap-2">
          <span className="bg-white border-2 border-brand-ink rounded-lg px-2 py-1 text-xs font-extrabold whitespace-nowrap">
            Aim: <span className="text-sky-700">{snap.angleDeg.toFixed(0)}°</span>
          </span>
          <input
            type="range"
            aria-label="Touch Aim Angle"
            min={-25}
            max={175}
            step={1}
            value={Math.round(snap.angleDeg)}
            onChange={(e) => gameBridge.setAim(Number(e.target.value))}
            className="flex-1 h-6 accent-sky-600 cursor-pointer"
          />
        </div>

        {/* Angle & Directional Hold-to-Aim Buttons */}
        <div className="flex items-center justify-between md:justify-start gap-2 md:order-1">
          <div className="hidden md:block bg-white border-2 border-brand-ink rounded-xl px-3 py-1.5 text-xs font-extrabold">
            Angle: <span data-testid="hud-angle" className="text-sky-700 text-sm">{snap.angleDeg.toFixed(0)}°</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Aim Left"
              onPointerDown={(e) => {
                e.currentTarget.blur();
                startHoldAim(3);
              }}
              onPointerUp={stopHoldAim}
              onPointerLeave={stopHoldAim}
              onPointerCancel={stopHoldAim}
              className="arcade-btn bg-white p-2 touch-none"
            >
              <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <button
              type="button"
              aria-label="Aim Up"
              onPointerDown={(e) => {
                e.currentTarget.blur();
                startHoldAim(1.5);
              }}
              onPointerUp={stopHoldAim}
              onPointerLeave={stopHoldAim}
              onPointerCancel={stopHoldAim}
              className="arcade-btn bg-white p-2 touch-none"
            >
              <ChevronUp className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <button
              type="button"
              aria-label="Aim Down"
              onPointerDown={(e) => {
                e.currentTarget.blur();
                startHoldAim(-1.5);
              }}
              onPointerUp={stopHoldAim}
              onPointerLeave={stopHoldAim}
              onPointerCancel={stopHoldAim}
              className="arcade-btn bg-white p-2 touch-none"
            >
              <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
            <button
              type="button"
              aria-label="Aim Right"
              onPointerDown={(e) => {
                e.currentTarget.blur();
                startHoldAim(-3);
              }}
              onPointerUp={stopHoldAim}
              onPointerLeave={stopHoldAim}
              onPointerCancel={stopHoldAim}
              className="arcade-btn bg-white p-2 touch-none"
            >
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* Pressure Meter */}
        <div className="flex-1 min-w-[180px] md:max-w-md flex items-center gap-2 md:order-2">
          <span className="text-xs font-extrabold whitespace-nowrap">
            Pressure: <span data-testid="hud-pressure">{Math.round(snap.pressure)}%</span>
          </span>
          <div className="flex-1 h-4 sm:h-5 bg-white border-2 border-brand-ink rounded-full overflow-hidden p-0.5">
            <div
              className="h-full rounded-full transition-all duration-75"
              style={{
                width: `${snap.pressure}%`,
                background:
                  snap.pressure > 80
                    ? '#ff4d6d'
                    : snap.pressure > 45
                    ? '#ffbe0b'
                    : '#2ec4b6',
              }}
            />
          </div>
        </div>

        {/* Unified Hold-to-Shoot Button (ergonomic on both Mobile & Desktop) */}
        <div className="flex items-center gap-2 md:order-3">
          <span className="hidden lg:inline text-[11px] font-bold text-brand-muted">
            Arrows: Aim • Hold SPACE / Button: Fire • R: Retry
          </span>
          <button
            type="button"
            data-testid="fire-charge-btn"
            disabled={snap.isShooting || !!completionState || !!failedState || paused}
            onPointerDown={(e) => {
              e.currentTarget.blur();
              gameBridge.startCharge();
            }}
            onPointerUp={() => gameBridge.releaseShot()}
            onPointerCancel={() => {
              if (snap.isCharging) gameBridge.releaseShot();
            }}
            onPointerLeave={() => {
              if (snap.isCharging) gameBridge.releaseShot();
            }}
            className={`arcade-btn w-full md:w-auto px-5 py-2.5 text-sm md:text-base flex items-center justify-center gap-2 touch-none ${
              snap.isCharging
                ? 'bg-rose-500 text-white animate-pulse'
                : 'bg-brand-primary text-brand-ink'
            }`}
          >
            <Droplets className="w-4 h-4" />
            {snap.isCharging ? 'CHHOD DE! (Release)' : 'HOLD TO SHOOT'}
          </button>
        </div>
      </footer>

      {/* Pause Modal */}
      {paused && (
        <div
          data-testid="pause-modal"
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="arcade-card w-full max-w-sm p-6 text-center space-y-4">
            <h2 className="font-display text-3xl font-bold">Game Paused</h2>
            <p className="text-sm font-bold text-brand-muted">
              Chintu break le raha hai. Wapas aake nishana lagao!
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                data-testid="pause-resume-btn"
                onClick={togglePause}
                className="arcade-btn w-full bg-brand-primary py-3 text-lg"
              >
                Resume (ESC)
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="arcade-btn w-full bg-white py-2.5 flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Restart Level
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="arcade-btn w-full bg-sky-100 py-2.5 flex items-center justify-center gap-2"
              >
                <Settings className="w-4 h-4" />
                Settings
              </button>
              <button
                type="button"
                data-testid="pause-exit-btn"
                onClick={onExitToMenu}
                className="arcade-btn w-full bg-rose-100 text-rose-800 py-2.5 flex items-center justify-center gap-2"
              >
                <Home className="w-4 h-4" />
                Exit to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Level Complete Modal */}
      {completionState && (
        <div
          data-testid="level-complete-modal"
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="arcade-card w-full max-w-md p-6 text-center space-y-4">
            <div className="inline-block bg-emerald-100 border-2 border-brand-ink px-3 py-1 rounded-full text-xs font-extrabold text-emerald-900">
              {completionState.result.hitBullseye ? '🎯 PERFECT BULLSEYE!' : '✅ TARGET HIT!'}
            </div>

            <h2 className="font-display text-3xl font-extrabold">
              {completionState.result.hitBullseye ? 'AREEE WAH! Sniper Bhai!' : 'Shabash! Level Clear!'}
            </h2>

            {/* 3-Star Display */}
            <div className="flex items-center justify-center gap-3 py-1">
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  className={`w-10 h-10 ${
                    n <= completionState.stars
                      ? 'fill-amber-400 text-amber-600 drop-shadow'
                      : 'text-slate-300'
                  }`}
                />
              ))}
            </div>

            <div className="bg-white rounded-2xl border-2 border-brand-ink p-3.5 text-sm font-bold space-y-1">
              <div className="flex justify-between">
                <span>Total Score:</span>
                <span className="text-amber-600 font-extrabold">{completionState.totalScore}</span>
              </div>
              <div className="flex justify-between">
                <span>Shots Used:</span>
                <span>
                  {completionState.shotsUsed} / {level.maxShots}
                </span>
              </div>
              {completionState.result.oneShotClear && (
                <div className="text-emerald-700 text-xs">⚡ One Shot Clear (+500)</div>
              )}
              {completionState.result.ringsPassed.length > 0 && (
                <div className="text-sky-700 text-xs">
                  ⭕ Trick Rings x{completionState.result.ringsPassed.length} (+{completionState.result.ringsPassed.length * 200})
                </div>
              )}
              {completionState.result.hitSecretTarget && (
                <div className="text-purple-700 text-xs">💎 Secret Target Bonus (+300)</div>
              )}
            </div>

            {completionState.unlockedAchievements.length > 0 && (
              <div className="bg-amber-100 border-2 border-brand-ink rounded-xl p-2.5 text-xs font-bold flex items-center justify-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600" />
                Unlocked: {completionState.unlockedAchievements.map((a) => a.title).join(', ')}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={handleRestart}
                className="arcade-btn bg-white px-4 py-3 flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                Replay
              </button>
              <button
                type="button"
                data-testid="next-level-btn"
                onClick={() => {
                  audioManager.playSfx('click');
                  onNextLevel();
                }}
                className="arcade-btn flex-1 bg-brand-primary py-3 text-lg flex items-center justify-center gap-2"
              >
                {level.id === 100 && mode === 'campaign' ? 'Victory Menu!' : 'Next Level'}
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over / Failed Modal */}
      {failedState && (
        <div
          data-testid="game-over-modal"
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="arcade-card w-full max-w-md p-6 text-center space-y-4">
            <div className="inline-block bg-rose-100 border-2 border-brand-ink px-3 py-1 rounded-full text-xs font-extrabold text-rose-800">
              OUT OF SHOTS!
            </div>
            <h2 className="font-display text-3xl font-extrabold">Balti Sookhi Reh Gayi!</h2>
            <p className="text-sm font-bold text-purple-800">
              “Koi nahi, dobara try kar. Iss baar dimaag bhi laga lena!”
            </p>
            <p className="text-xs font-bold text-brand-muted">
              Tip: Blue dotted line teri pichli shot dikhati hai — usse compare karke adjust kar!
            </p>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={onExitToMenu}
                className="arcade-btn bg-white px-4 py-3 flex items-center justify-center gap-1.5"
              >
                <Home className="w-4 h-4" />
                Menu
              </button>
              <button
                type="button"
                data-testid="retry-level-btn"
                onClick={handleRestart}
                className="arcade-btn flex-1 bg-brand-primary py-3 text-lg flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-5 h-5" />
                Try Again (ENTER)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
