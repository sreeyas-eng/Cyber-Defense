import { COLORS } from './utils.js';
import { Player } from './player.js';
import { Network } from './network.js';
import { FirewallManager } from './firewall.js';
import { EnemyManager } from './enemies.js';
import { LevelManager } from './levels.js';
import { UI } from './ui.js';

/**
 * Default configuration for Cyber Defense.
 */
export const GAME_CONFIG = Object.freeze({
  canvas: Object.freeze({
    width: 1280,
    height: 720,
  }),
  title: 'Cyber Defense',
  initialScore: 0,
  initialState: 'Standby',
  defaultDifficulty: 'normal',
});

/**
 * Core game coordinator managing configuration, main loop, updates, and Canvas rendering.
 */
export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} [config]
   */
  constructor(canvas, config = {}) {
    if (!(canvas instanceof HTMLCanvasElement)) {
      throw new Error('A valid HTMLCanvasElement is required to construct Game.');
    }

    this.canvas = canvas;
    this.ctx = null;

    this.config = {
      ...GAME_CONFIG,
      ...config,
      canvas: {
        ...GAME_CONFIG.canvas,
        ...(config.canvas || {}),
      },
    };

    this.player = new Player({ initialScore: this.config.initialScore });
    this.network = new Network();
    this.firewallManager = new FirewallManager();
    this.enemyManager = new EnemyManager();
    this.levelManager = new LevelManager();
    this.ui = new UI();

    this.state = this.config.initialState;
    this.difficulty = this.config.defaultDifficulty;

    this.running = false;
    this.rafId = null;
    this.lastTimestamp = null;
    this.deltaTime = 0;
    this.elapsedTime = 0;
    this.frameCount = 0;

    this._boundLoop = this.loop.bind(this);
  }

  /**
   * Configure Canvas dimensions and acquire its 2D rendering context.
   */
  initCanvas() {
    this.canvas.width = this.config.canvas.width;
    this.canvas.height = this.config.canvas.height;

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to acquire 2D rendering context for #game-canvas.');
    }
    this.ctx = ctx;
  }

  /**
   * Initialize Canvas, game state, subsystems, and HUD readouts.
   */
  init() {
    this.initCanvas();

    if (typeof document !== 'undefined' && this.config.title) {
      document.title = this.config.title;
    }

    const level = this.levelManager.getCurrentLevel();
    this.player = new Player({
      startingResources: level.startingResources,
      initialScore: this.config.initialScore,
    });

    this.network.loadTopology(level.topology);
    this.firewallManager.reset();
    this.enemyManager.reset();

    this.state = this.config.initialState;
    this.difficulty = this.config.defaultDifficulty;
    this.deltaTime = 0;
    this.elapsedTime = 0;
    this.frameCount = 0;
    this.lastTimestamp = null;

    this.ui.update({
      title: this.config.title,
      score: this.player.score,
      integrity: this.player.integrity,
      resources: this.player.resources,
      level: level.id,
      difficulty: this.difficulty,
      status: this.state,
    });
  }

  /**
   * Start the requestAnimationFrame loop while preventing duplicate loops.
   */
  start() {
    if (this.running || this.rafId !== null) {
      return;
    }
    if (!this.ctx) {
      this.init();
    }

    this.running = true;
    this.lastTimestamp = null;
    this.rafId = requestAnimationFrame(this._boundLoop);
  }

  /**
   * Stop the animation loop and clear the scheduled frame handle.
   */
  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTimestamp = null;
  }

  /**
   * Main animation frame callback computing delta time and separating update/render.
   * @param {number} timestamp
   */
  loop(timestamp) {
    if (!this.running) {
      this.rafId = null;
      return;
    }

    if (this.lastTimestamp === null) {
      this.lastTimestamp = timestamp;
    }

    const rawDelta = (timestamp - this.lastTimestamp) / 1000;
    this.deltaTime = Math.min(Math.max(rawDelta, 0), 0.1);
    this.lastTimestamp = timestamp;

    this.update(this.deltaTime);
    this.render();

    if (this.running) {
      this.rafId = requestAnimationFrame(this._boundLoop);
    }
  }

  /**
   * Advance game state and subsystems by delta time (in seconds).
   * @param {number} deltaTime
   */
  update(deltaTime) {
    this.elapsedTime += deltaTime;
    this.frameCount += 1;

    this.network.update(deltaTime);
    this.firewallManager.update(deltaTime);
    this.enemyManager.update(deltaTime);
  }

  /**
   * Render background, subsystems, and status overlay onto the Canvas.
   */
  render() {
    const { ctx, canvas } = this;
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    this.drawGrid();
    this.network.render(ctx);
    this.firewallManager.render(ctx);
    this.enemyManager.render(ctx);

    this.renderStatusBanner(ctx);
  }

  /**
   * Render subtle tactical background grid lines.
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

  /**
   * Render subtle engine status and loop telemetry on the Canvas.
   * @param {CanvasRenderingContext2D} ctx
   */
  renderStatusBanner(ctx) {
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 2.5);

    ctx.save();
    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 14px "Segoe UI", Roboto, sans-serif';
    ctx.fillText(
      `${this.config.title.toUpperCase()} // ${this.state.toUpperCase()} (${this.difficulty.toUpperCase()})`,
      36,
      34
    );

    // Subtle heartbeat dot confirming active animation loop
    ctx.beginPath();
    ctx.arc(22, 29, 4, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0, 229, 255, ${(0.35 + pulse * 0.65).toFixed(2)})`;
    ctx.fill();
    ctx.restore();
  }
}
