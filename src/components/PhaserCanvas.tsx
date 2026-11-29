import React, { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { MainScene } from '../game/MainScene';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../physics/constants';

export const PhaserCanvas: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    const isLowEnd =
      typeof navigator !== 'undefined' &&
      ((navigator.hardwareConcurrency ?? 8) <= 4 ||
        ((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8) <= 4);

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      parent: containerRef.current,
      width: WORLD_WIDTH,
      height: WORLD_HEIGHT,
      backgroundColor: '#111827',
      scale: {
        mode: Phaser.Scale.EXPAND,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      fps: {
        target: isLowEnd ? 45 : 60,
        smoothStep: true,
      },
      scene: [MainScene],
      render: {
        antialias: !isLowEnd,
        roundPixels: true,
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
