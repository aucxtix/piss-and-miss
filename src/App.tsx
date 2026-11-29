import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { audioManager } from './audio/audioManager';
import { MainMenu } from './components/MainMenu';
import { getLevelById } from './levels/campaign';
import { evaluateNewAchievements, COSMETICS } from './systems/achievements';
import {
  generateDailyChallengeLevel,
  generateEndlessWaveLevel,
  getTodayDateKey,
} from './systems/gameModes';
import { loadSaveData, persistSaveData, resetSaveData } from './systems/saveManager';
import { gameBridge } from './game/GameBridge';
import {
  AchievementDef,
  GameMode,
  GameSettings,
  LevelConfig,
  SaveData,
  ScreenName,
  ShotResult,
  WorldId,
} from './types/game';

const loadGameView = () => import('./components/GameView').then((m) => ({ default: m.GameView }));
const GameView = lazy(loadGameView);
const WorldMapScreen = lazy(() =>
  import('./components/WorldMapScreen').then((m) => ({ default: m.WorldMapScreen }))
);
const LevelSelectScreen = lazy(() =>
  import('./components/LevelSelectScreen').then((m) => ({ default: m.LevelSelectScreen }))
);
const ProgressScreen = lazy(() =>
  import('./components/ProgressScreen').then((m) => ({ default: m.ProgressScreen }))
);
const AchievementsScreen = lazy(() =>
  import('./components/AchievementsScreen').then((m) => ({ default: m.AchievementsScreen }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);

const ScreenLoader: React.FC = () => (
  <div className="w-full h-full flex items-center justify-center bg-slate-950 text-amber-300 font-bold text-lg tracking-wide">
    Loading Arena...
  </div>
);

export const App: React.FC = () => {
  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<ScreenName>('menu');
  const [selectedWorld, setSelectedWorld] = useState<WorldId>(1);
  const [activeMode, setActiveMode] = useState<GameMode>('campaign');
  const [activeLevel, setActiveLevel] = useState<LevelConfig>(() => getLevelById(1));
  const [speedrunStep, setSpeedrunStep] = useState(1);
  const [speedrunStartMs, setSpeedrunStartMs] = useState(0);
  const [endlessWave, setEndlessWave] = useState(1);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Sync audio & cosmetic to bridge whenever save changes
  useEffect(() => {
    audioManager.updateSettings(save.settings);
    gameBridge.settings = save.settings;
    gameBridge.cosmetic =
      COSMETICS.find((c) => c.id === save.selectedCosmetic) ?? COSMETICS[0];
    gameBridge.notifyConfigUpdated();
  }, [save.settings, save.selectedCosmetic]);

  // Warm-prefetch the Phaser game chunk during browser idle time so slower connections load cleanly
  useEffect(() => {
    const win = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (win.requestIdleCallback) {
      const id = win.requestIdleCallback(() => {
        void loadGameView();
      }, { timeout: 1800 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => {
      void loadGameView();
    }, 600);
    return () => window.clearTimeout(timer);
  }, []);

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSaveData(next);
      return next;
    });
  }, []);

  const handleUpdateSettings = useCallback(
    (nextSettings: GameSettings) => {
      updateSave((prev) => ({ ...prev, settings: nextSettings }));
    },
    [updateSave]
  );

  const launchCampaignLevel = (levelId: number, precisionOverride = false) => {
    audioManager.unlock();
    audioManager.playSfx('click');
    const base = getLevelById(levelId);
    const levelToPlay: LevelConfig = precisionOverride
      ? { ...base, maxShots: 2, title: `Precision: ${base.title}` }
      : base;
    setActiveMode(precisionOverride ? 'precision' : 'campaign');
    setActiveLevel(levelToPlay);
    setScreen('playing');
  };

  const handleStartMode = (mode: GameMode) => {
    audioManager.unlock();
    audioManager.playSfx('click');
    setActiveMode(mode);
    if (mode === 'speedrun') {
      setSpeedrunStep(1);
      setSpeedrunStartMs(Date.now());
      setActiveLevel(getLevelById(1));
    } else if (mode === 'endless') {
      setEndlessWave(1);
      setActiveLevel(generateEndlessWaveLevel(1));
    } else if (mode === 'daily') {
      setActiveLevel(generateDailyChallengeLevel());
    } else if (mode === 'precision') {
      const targetLvl = getLevelById(Math.max(1, Math.min(save.unlockedLevel, 50)));
      setActiveLevel({ ...targetLvl, maxShots: 2, title: `Precision: ${targetLvl.title}` });
    } else {
      setActiveLevel(getLevelById(save.unlockedLevel));
    }
    setScreen('playing');
  };

  const handleLevelComplete = useCallback(
    (
      lvl: LevelConfig,
      shot: ShotResult,
      stars: 1 | 2 | 3,
      _shotsUsed: number,
      totalScore: number
    ): AchievementDef[] => {
      let unlockedList: AchievementDef[] = [];

      updateSave((prev) => {
        const next: SaveData = {
          ...prev,
          levels: { ...prev.levels },
          stats: { ...prev.stats },
          achievements: [...prev.achievements],
          unlockedCosmetics: [...prev.unlockedCosmetics],
        };

        next.stats.totalShots += 1;
        next.stats.totalHits += 1;
        if (shot.hitBullseye) next.stats.totalBullseyes += 1;
        next.stats.consecutiveHits += 1;
        if (next.stats.consecutiveHits > next.stats.bestConsecutiveHits) {
          next.stats.bestConsecutiveHits = next.stats.consecutiveHits;
        }
        if (shot.hitSecretTarget) next.stats.secretsFound += 1;
        next.stats.ringsPassed += shot.ringsPassed.length;
        next.stats.totalScore += totalScore;

        if (activeMode === 'campaign') {
          const oldProg = next.levels[lvl.id];
          next.levels[lvl.id] = {
            completed: true,
            stars: Math.max(oldProg?.stars ?? 0, stars) as 0 | 1 | 2 | 3,
            bestScore: Math.max(oldProg?.bestScore ?? 0, totalScore),
            bestAccuracyDist:
              oldProg?.bestAccuracyDist !== undefined
                ? Math.min(oldProg.bestAccuracyDist, shot.closestDistanceToTarget)
                : shot.closestDistanceToTarget,
            secretFound: Boolean(oldProg?.secretFound || shot.hitSecretTarget),
            attempts: (oldProg?.attempts ?? 0) + 1,
            bestGhost:
              !oldProg || totalScore >= oldProg.bestScore ? shot.trajectory : oldProg.bestGhost,
          };

          if (lvl.id >= next.unlockedLevel && lvl.id < 100) {
            next.unlockedLevel = lvl.id + 1;
          }
        } else if (activeMode === 'daily') {
          const today = getTodayDateKey();
          if (!next.stats.dailyCompletedDates.includes(today)) {
            next.stats.dailyCompletedDates = [...next.stats.dailyCompletedDates, today];
          }
        } else if (activeMode === 'endless') {
          if (endlessWave > next.stats.endlessBestWave) {
            next.stats.endlessBestWave = endlessWave;
          }
        } else if (activeMode === 'speedrun' && speedrunStep >= 5) {
          const elapsed = Date.now() - speedrunStartMs;
          if (next.stats.speedrunBestMs === null || elapsed < next.stats.speedrunBestMs) {
            next.stats.speedrunBestMs = elapsed;
          }
        }

        const evalRes = evaluateNewAchievements(next, lvl.id, 50, shot);
        unlockedList = evalRes.newlyUnlocked;
        for (const a of evalRes.newlyUnlocked) {
          next.achievements.push(a.id);
        }
        for (const c of evalRes.unlockedCosmetics) {
          if (!next.unlockedCosmetics.includes(c)) {
            next.unlockedCosmetics.push(c);
          }
        }

        return next;
      });

      return unlockedList;
    },
    [activeMode, endlessWave, speedrunStep, speedrunStartMs, updateSave]
  );

  const handleNextLevel = useCallback(() => {
    if (activeMode === 'campaign') {
      if (activeLevel.id < 100) {
        setActiveLevel(getLevelById(activeLevel.id + 1));
      } else {
        setScreen('achievements');
      }
    } else if (activeMode === 'speedrun') {
      if (speedrunStep < 5) {
        const nextStep = speedrunStep + 1;
        setSpeedrunStep(nextStep);
        setActiveLevel(getLevelById(nextStep * 2));
      } else {
        setScreen('progress');
      }
    } else if (activeMode === 'endless') {
      const nextWave = endlessWave + 1;
      setEndlessWave(nextWave);
      setActiveLevel(generateEndlessWaveLevel(nextWave));
    } else if (activeMode === 'precision') {
      const nextId = Math.min(100, activeLevel.id + 1);
      const base = getLevelById(nextId);
      setActiveLevel({ ...base, maxShots: 2, title: `Precision: ${base.title}` });
    } else {
      setScreen('menu');
    }
  }, [activeMode, activeLevel.id, endlessWave, speedrunStep]);

  const modeLabel =
    activeMode === 'speedrun'
      ? `SPEEDRUN ${speedrunStep}/5`
      : activeMode === 'endless'
      ? `ENDLESS WAVE ${endlessWave}`
      : activeMode === 'daily'
      ? 'DAILY CHALLENGE'
      : activeMode === 'precision'
      ? 'PRECISION 2-SHOT'
      : undefined;

  return (
    <div className="w-full h-full">
      {screen === 'menu' && (
        <MainMenu
          save={save}
          onPlayContinue={() => launchCampaignLevel(save.unlockedLevel)}
          onOpenWorlds={() => {
            audioManager.playSfx('click');
            setScreen('worlds');
          }}
          onStartMode={handleStartMode}
          onOpenAchievements={() => {
            audioManager.playSfx('click');
            setScreen('achievements');
          }}
          onOpenProgress={() => {
            audioManager.playSfx('click');
            setScreen('progress');
          }}
          onOpenSettings={() => {
            audioManager.playSfx('click');
            setShowSettingsModal(true);
          }}
        />
      )}

      <Suspense fallback={<ScreenLoader />}>
        {screen === 'worlds' && (
          <WorldMapScreen
            save={save}
            onSelectWorld={(worldId) => {
              audioManager.playSfx('click');
              setSelectedWorld(worldId);
              setScreen('levels');
            }}
            onBack={() => setScreen('menu')}
          />
        )}

        {screen === 'levels' && (
          <LevelSelectScreen
            worldId={selectedWorld}
            save={save}
            onSelectLevel={(id) => launchCampaignLevel(id)}
            onBack={() => setScreen('worlds')}
          />
        )}

        {screen === 'achievements' && (
          <AchievementsScreen
            save={save}
            onSelectCosmetic={(id) => {
              audioManager.playSfx('click');
              updateSave((prev) => ({ ...prev, selectedCosmetic: id }));
            }}
            onBack={() => setScreen('menu')}
          />
        )}

        {screen === 'progress' && (
          <ProgressScreen save={save} onBack={() => setScreen('menu')} />
        )}

        {screen === 'playing' && (
          <GameView
            level={activeLevel}
            mode={activeMode}
            modeLabel={modeLabel}
            save={save}
            onUpdateSettings={handleUpdateSettings}
            onOpenSettings={() => setShowSettingsModal(true)}
            onLevelComplete={handleLevelComplete}
            onNextLevel={handleNextLevel}
            onExitToMenu={() => {
              audioManager.playSfx('click');
              setScreen('menu');
            }}
          />
        )}

        {showSettingsModal && (
          <SettingsModal
            settings={save.settings}
            onChange={handleUpdateSettings}
            onResetProgress={() => {
              const fresh = resetSaveData();
              setSave(fresh);
              setShowSettingsModal(false);
              setScreen('menu');
            }}
            onClose={() => setShowSettingsModal(false)}
          />
        )}
      </Suspense>
    </div>
  );
};

export default App;
