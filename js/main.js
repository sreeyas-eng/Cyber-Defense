import { Game, GAME_CONFIG } from './game.js';

let activeGame = null;

/**
 * Centralized game initialization entry point.
 * Ensures a single Canvas, event setup, and animation loop are active at any time.
 *
 * @param {object} [configOverrides]
 * @returns {Game}
 */
export function initGame(configOverrides = {}) {
  const canvas = document.getElementById('game-canvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Could not locate #game-canvas element.');
  }

  // Tear down any existing instance to prevent duplicate loops or leaked listeners.
  if (activeGame) {
    activeGame.destroy();
  }

  const mergedConfig = {
    ...GAME_CONFIG,
    ...configOverrides,
    canvas: {
      ...GAME_CONFIG.canvas,
      ...(configOverrides.canvas || {}),
    },
  };

  activeGame = new Game(canvas, mergedConfig);
  activeGame.init();
  activeGame.start();

  return activeGame;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initGame(), { once: true });
} else {
  initGame();
}
