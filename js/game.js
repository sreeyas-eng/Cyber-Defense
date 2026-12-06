import { COLORS } from './utils.js';
import { Player } from './player.js';
import { Network } from './network.js';
import { FirewallManager } from './firewall.js';
import { EnemyManager } from './enemies.js';
import { LevelManager } from './levels.js';
import { UI } from './ui.js';

/**
 * Core game coordinator managing the main loop, subsystems, and Canvas rendering.
 */
export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    this.player = new Player();
    this.network = new Network();
    this.firewallManager = new FirewallManager();
    this.enemyManager = new EnemyManager();
    this.levelManager = new LevelManager();
    this.ui = new UI();

    this.running = false;
    this.lastTimestamp = 0;
    this.status = 'Initialized';
    this.rafId = null;
  }

  /**
   * Initialize subsystems and load the first sector layout.
   */
  init() {
    const level = this.levelManager.getCurrentLevel();
    this.player = new Player({ startingResources: level.startingResources });
    this.network.loadTopology(level.topology);
    this.firewallManager.reset();
    this.enemyManager.reset();
    this.status = 'Standby';

    this.ui.update({
      integrity: this.player.integrity,
      resources: this.player.resources,
      level: level.id,
      status: this.status,
    });
  }

  /**
   * Start the main animation loop.
   */
  start() {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = performance.now();

    const loop = (timestamp) => {
      if (!this.running) return;
      const dt = Math.min((timestamp - this.lastTimestamp) / 1000, 0.1);
      this.lastTimestamp = timestamp;

      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };

    this.rafId = requestAnimationFrame(loop);
  }

  /**
   * Stop the main animation loop.
   */
  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /**
   * Advance game subsystems by delta time (seconds).
   * @param {number} dt
   */
  update(dt) {
    this.network.update(dt);
    this.firewallManager.update(dt);
    this.enemyManager.update(dt);
  }

  /**
   * Draw background grid, subsystems, and initialization status banner.
   */
  render() {
    const { ctx, canvas } = this;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Background fill
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    this.drawGrid();
    this.network.render(ctx);
    this.firewallManager.render(ctx);
    this.enemyManager.render(ctx);

    // Initialization confirmation label
    ctx.save();
    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 14px "Segoe UI", Roboto, sans-serif';
    ctx.fillText('CYBER DEFENSE // ENGINE READY', 24, 34);
    ctx.restore();
  }

  /**
   * Draw subtle tactical background grid on the Canvas.
   */
  drawGrid() {
    const { ctx, canvas } = this;
    const step = 40;

    ctx.save();
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;

    for (let x = 0; x <= canvas.width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }

    for (let y = 0; y <= canvas.height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    ctx.restore();
  }
}
