import { Game } from './game.js';

/**
 * Bootstrap Cyber Defense once the DOM is ready.
 */
function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Could not locate #game-canvas element.');
  }

  const game = new Game(canvas);
  game.init();
  game.start();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
