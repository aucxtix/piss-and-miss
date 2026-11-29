import React, { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { gameBridge } from '../game/GameBridge';
import { MainScene } from '../game/MainScene';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../physics/constants';
import { resolveGraphicsProfile, resolveResolutionScale } from '../systems/quality';

export const PhaserCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    const profile = resolveGraphicsProfile(gameBridge.settings);
    const resScale = resolveResolutionScale(gameBridge.settings);

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      parent: containerRef.current,
      width: Math.round(WORLD_WIDTH * resScale),
      height: Math.round(WORLD_HEIGHT * resScale),
      backgroundColor: '#111827',
      scale: {
        mode: Phaser.Scale.EXPAND,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      fps: {
        target: profile.targetFps,
        smoothStep: true,
      },
      scene: [MainScene],
      render: {
        antialias: profile.antialias,
        roundPixels: profile.roundPixels,
        powerPreference: 'default',
      },
    };

    const game = new Phaser.Game(config);
    gameRef.current = game;

    const handleResize = () => {
      game.scale.refresh();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      game.destroy(true);
      gameRef.current = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="phaser-container"
      className="w-full h-full overflow-hidden touch-none"
    />
  );
};
