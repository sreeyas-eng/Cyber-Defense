import { COLORS, clamp } from './utils.js';
import {
  createBackgroundLayer,
  drawBackgroundAmbient,
  drawBackgroundGrid,
  drawEndStateCanvasEffect,
  drawFeedbackBanner,
  drawLevelTransition,
  drawTrainingBanner,
} from './renderer.js';
import { EventBus, InputEventManager } from './events.js';
import { GAME_STATES, GameStateManager } from './state.js';
import { Player } from './player.js';
import { Network, NODE_STATES } from './network.js';
import { FIREWALL_CONFIG, FirewallManager } from './firewall.js';
import { EnemyManager } from './enemies.js';
import { BlockerManager } from './blockers.js';
import { LevelManager } from './levels.js';
import { SCORE_RULES, ScoreManager, calculatePerformanceRating } from './scoring.js';
import { GameTimer } from './timer.js';
import { AudioManager, SOUND_EFFECTS } from './audio.js';
import { UI } from './ui.js';

export { GAME_STATES, GameStateManager } from './state.js';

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
  initialState: GAME_STATES.MENU,
  defaultDifficulty: 'normal',
});

/**
 * Core game coordinator managing configuration, state transitions, events, loop, and rendering.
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
    this.backgroundLayer = null;

    this.config = {
      ...GAME_CONFIG,
      ...config,
      canvas: {
        ...GAME_CONFIG.canvas,
        ...(config.canvas || {}),
      },
    };

    this.logicalWidth = this.config.canvas.width;
    this.logicalHeight = this.config.canvas.height;
    this.canvasScale = 1;

    this.eventBus = new EventBus();
    this.stateManager = new GameStateManager({
      initialState: this.config.initialState,
      eventBus: this.eventBus,
    });
    this.inputManager = new InputEventManager({
      canvas: this.canvas,
      eventBus: this.eventBus,
      logicalWidth: this.logicalWidth,
      logicalHeight: this.logicalHeight,
    });

    this.player = new Player({ initialScore: this.config.initialScore });
    this.network = new Network();
    this.firewallManager = new FirewallManager({ eventBus: this.eventBus });
    this.enemyManager = new EnemyManager({ eventBus: this.eventBus });
    this.blockerManager = new BlockerManager({ eventBus: this.eventBus });
    this.levelManager = new LevelManager({ eventBus: this.eventBus });
    this.scoreManager = new ScoreManager({
      levelCount: this.levelManager.getLevelCount(),
      eventBus: this.eventBus,
    });
    this.timer = new GameTimer({ eventBus: this.eventBus });
    this.audioManager = new AudioManager({ eventBus: this.eventBus });
    this.ui = new UI({ eventBus: this.eventBus });

    this.difficulty = this.config.defaultDifficulty;
    this.gameOverReason = null;
    this.levelTransition = null;
    this.awaitingLevelIntro = false;
    /** @type {Map<number, { nodesSurvived: number, nodesTotal: number, criticalSurvived: number, criticalTotal: number, integrity: number }>} */
    this.runLevelStats = new Map();

    this.running = false;
    this.rafId = null;
    this.lastTimestamp = null;
    this.deltaTime = 0;
    this.elapsedTime = 0;
    this.frameCount = 0;
    this.feedback = null;

    this._boundLoop = this.loop.bind(this);
    this._unsubscribers = [];
    this._resizeAbortController = null;
    this._resizeObserver = null;
    this._resizeRafId = null;
    this._objectiveCache = {
      currentWave: 0,
      totalWaves: 0,
      clearedThreats: 0,
      totalThreats: 0,
      remainingThreats: 0,
      awaitingLaunch: false,
    };
    this._trainingBanner = { tag: '', text: '', tone: 'cyan' };
  }

  /**
   * Configure logical Canvas dimensions, acquire its 2D context, and bind responsive resize handlers.
   */
  initCanvas() {
    this.logicalWidth = this.config.canvas.width;
    this.logicalHeight = this.config.canvas.height;
    this.canvas.dataset.logicalWidth = String(this.logicalWidth);
    this.canvas.dataset.logicalHeight = String(this.logicalHeight);
    this.inputManager.setLogicalSize(this.logicalWidth, this.logicalHeight);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to acquire 2D rendering context for #game-canvas.');
    }
    this.ctx = ctx;
    this.resizeCanvas({ forceBackgroundRebuild: true });
    this.bindResizeListeners();
  }

  /**
   * Scale Canvas backing buffer for crisp rendering across laptop/desktop DPIs while
   * preserving exact 16:9 proportions and logical game coordinates.
   * @param {object} [options]
   * @param {boolean} [options.forceBackgroundRebuild=false]
   */
  resizeCanvas({ forceBackgroundRebuild = false } = {}) {
    if (!this.canvas || !this.ctx) return;

    const wrapper = this.canvas.parentElement || this.canvas;
    const rect = wrapper.getBoundingClientRect ? wrapper.getBoundingClientRect() : null;
    const displayWidth = Math.max(1, rect?.width || this.canvas.clientWidth || this.logicalWidth);
    const dpr = typeof window !== 'undefined' ? clamp(window.devicePixelRatio || 1, 1, 2) : 1;
    const targetScale = clamp((displayWidth * dpr) / this.logicalWidth, 1, 2);

    const targetPixelWidth = Math.round(this.logicalWidth * targetScale);
    const targetPixelHeight = Math.round(this.logicalHeight * targetScale);
    const sizeChanged =
      this.canvas.width !== targetPixelWidth || this.canvas.height !== targetPixelHeight;

    if (sizeChanged) {
      this.canvas.width = targetPixelWidth;
      this.canvas.height = targetPixelHeight;
    }

    this.canvasScale = targetPixelWidth / this.logicalWidth;
    this.ctx.setTransform(this.canvasScale, 0, 0, targetPixelHeight / this.logicalHeight, 0, 0);

    if (forceBackgroundRebuild || sizeChanged || !this.backgroundLayer) {
      this.backgroundLayer = createBackgroundLayer(
        targetPixelWidth,
        targetPixelHeight,
        this.logicalWidth,
        this.logicalHeight
      );
    }

    if (sizeChanged && !this.running) {
      this.render();
    }
  }

  /**
   * Attach debounced window/container resize and tab-visibility listeners.
   */
  bindResizeListeners() {
    this.unbindResizeListeners();

    const scheduleResize = () => {
      if (this._resizeRafId !== null || typeof requestAnimationFrame !== 'function') {
        return;
      }
      this._resizeRafId = requestAnimationFrame(() => {
        this._resizeRafId = null;
        this.resizeCanvas();
      });
    };

    if (typeof AbortController !== 'undefined') {
      this._resizeAbortController = new AbortController();
      const { signal } = this._resizeAbortController;

      if (typeof window !== 'undefined') {
        window.addEventListener('resize', scheduleResize, { signal, passive: true });
      }
      if (typeof document !== 'undefined') {
        document.addEventListener(
          'visibilitychange',
          () => {
            if (document.visibilityState === 'visible') {
              this.lastTimestamp = null;
              scheduleResize();
            }
          },
          { signal }
        );
      }
    }

    if (typeof ResizeObserver !== 'undefined' && this.canvas?.parentElement) {
      this._resizeObserver = new ResizeObserver(() => scheduleResize());
      this._resizeObserver.observe(this.canvas.parentElement);
    }
  }

  /**
   * Remove resize and visibility listeners cleanly on teardown.
   */
  unbindResizeListeners() {
    if (this._resizeRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._resizeRafId);
      this._resizeRafId = null;
    }
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    if (this._resizeAbortController) {
      this._resizeAbortController.abort();
      this._resizeAbortController = null;
    }
  }

  /**
   * Subscribe internal game handlers to the centralized EventBus.
   */
  bindEvents() {
    this.unbindEvents();

    this._unsubscribers.push(
      this.eventBus.on('state:changed', ({ to }) => {
        if (to === GAME_STATES.PLAYING) {
          if (!this.awaitingLevelIntro) {
            this.timer.start();
          }
        } else if (to === GAME_STATES.PAUSED) {
          this.timer.pause();
          this.clearCanvasHover();
        } else {
          this.timer.stop();
          this.clearCanvasHover();
          if (to !== GAME_STATES.MENU) {
            this.enemyManager.stopSpawning();
          }
          if (to === GAME_STATES.LEVEL_COMPLETE) {
            this.audioManager.play(SOUND_EFFECTS.LEVEL_COMPLETE);
          } else if (to === GAME_STATES.GAME_OVER) {
            this.audioManager.play(SOUND_EFFECTS.GAME_OVER);
          } else if (to === GAME_STATES.VICTORY) {
            this.audioManager.play(SOUND_EFFECTS.VICTORY);
          }
        }
        this.syncUI();
      }),
      this.eventBus.on('level:loaded', () => this.syncUI()),
      this.eventBus.on('progression:updated', () => this.syncUI()),
      this.eventBus.on('audio:changed', () => this.syncUI()),
      this.eventBus.on('ui:buttonClick', () => this.audioManager.play(SOUND_EFFECTS.BUTTON_CLICK)),
      this.eventBus.on('ui:muteToggle', () => this.audioManager.toggleMute()),
      this.eventBus.on('ui:volumeChange', (payload) =>
        this.audioManager.setMasterVolume(payload?.volume)
      ),
      this.eventBus.on('ui:start', () => this.startGame()),
      this.eventBus.on('ui:playAgain', () => this.playAgain()),
      this.eventBus.on('ui:selectLevel', (payload) => this.selectAndStartLevel(payload?.levelIndex)),
      this.eventBus.on('ui:resetProgression', () => this.resetCampaignProgression()),
      this.eventBus.on('ui:startLevel', () => this.beginLevelPlay()),
      this.eventBus.on('ui:resume', () => this.resumeGame()),
      this.eventBus.on('ui:pauseToggle', () => this.togglePause()),
      this.eventBus.on('ui:increaseAllocation', () => this.allocateFirewallToSelectedNode()),
      this.eventBus.on('ui:decreaseAllocation', () => this.decreaseFirewallAllocation()),
      this.eventBus.on('ui:launchWave', () => this.launchCurrentWave()),
      this.eventBus.on('ui:nextLevel', () => this.advanceLevel()),
      this.eventBus.on('ui:reset', () => this.restartCurrentRun()),
      this.eventBus.on('ui:menu', () => this.returnToMenu()),
      this.eventBus.on('node:selected', () => {
        this.audioManager.play(SOUND_EFFECTS.NODE_SELECT);
        this.syncUI();
      }),
      this.eventBus.on('node:cleared', () => this.syncUI()),
      this.eventBus.on('node:destroyed', () => this.audioManager.play(SOUND_EFFECTS.NODE_DESTROYED)),
      this.eventBus.on('firewall:deployed', () =>
        this.audioManager.play(SOUND_EFFECTS.FIREWALL_ALLOCATE)
      ),
      this.eventBus.on('firewall:upgraded', () =>
        this.audioManager.play(SOUND_EFFECTS.FIREWALL_ALLOCATE)
      ),
      this.eventBus.on('firewall:downgraded', () =>
        this.audioManager.play(SOUND_EFFECTS.FIREWALL_ALLOCATE)
      ),
      this.eventBus.on('firewall:removed', () =>
        this.audioManager.play(SOUND_EFFECTS.FIREWALL_ALLOCATE)
      ),
      this.eventBus.on('action:invalid', ({ tone } = {}) => {
        if (tone === 'danger') {
          this.audioManager.play(SOUND_EFFECTS.INVALID_ACTION);
        }
      }),
      this.eventBus.on('input:pauseToggle', () => this.togglePause()),
      this.eventBus.on('input:reset', () => {
        if (!this.stateManager.is(GAME_STATES.MENU)) {
          this.restartCurrentRun();
        }
      }),
      this.eventBus.on('input:confirm', () => this.handleConfirmInput()),
      this.eventBus.on('input:canvasClick', ({ x, y }) => this.handleCanvasClick(x, y)),
      this.eventBus.on('input:canvasMove', ({ x, y }) => this.handleCanvasHover(x, y)),
      this.eventBus.on('input:canvasLeave', () => this.clearCanvasHover()),
      this.eventBus.on('input:selectNextNode', () => this.selectAdjacentNode(1)),
      this.eventBus.on('input:selectPrevNode', () => this.selectAdjacentNode(-1)),
      this.eventBus.on('input:selectNodeIndex', ({ index }) => this.selectNodeByIndex(index)),
      this.eventBus.on('input:deselectNode', () => this.deselectCurrentNode()),
      this.eventBus.on('input:increaseAllocation', () => this.allocateFirewallToSelectedNode()),
      this.eventBus.on('input:decreaseAllocation', () => this.decreaseFirewallAllocation()),
      this.eventBus.on('threat:spawned', () => {
        if (this.stateManager.is(GAME_STATES.PLAYING)) {
          this.syncUI();
        }
      }),
      this.eventBus.on('wave:final', () => {
        if (this.stateManager.is(GAME_STATES.PLAYING)) {
          this.showFeedback('FINAL ASSAULT WAVE INCOMING — DEFEND CRITICAL NODES!', 'danger', 2.8);
        }
      }),
      this.eventBus.on('threat:removed', () => {
        if (this.stateManager.is(GAME_STATES.PLAYING)) {
          this.syncUI();
        }
      }),
      this.eventBus.on('threat:neutralized', ({ threat }) => this.handleThreatNeutralized(threat)),
      this.eventBus.on('threat:collision', (payload) => this.handleThreatCollision(payload)),
      this.eventBus.on('threat:reachedNode', ({ threat, node }) =>
        this.handleThreatAttackNode(threat, node)
      ),
      this.eventBus.on('threat:reachedCore', ({ threat, node }) =>
        this.handleThreatReachedCore(threat, node)
      )
    );
  }

  /**
   * Remove registered EventBus listeners owned by this Game instance.
   */
  unbindEvents() {
    for (const unsubscribe of this._unsubscribers) {
      unsubscribe();
    }
    this._unsubscribers = [];
  }

  /**
   * Initialize Canvas, centralized event listeners, level 1, subsystems, and HUD.
   */
  init() {
    this.initCanvas();

    if (typeof document !== 'undefined' && this.config.title) {
      document.title = this.config.title;
    }

    this.bindEvents();
    this.inputManager.bind();
    this.reset({ toMenu: true, levelIndex: 0 });
  }

  /**
   * Reset level-specific state, current sector topology, player resources, and entities.
   * Preserves total campaign score across earlier levels when requested or advancing sectors.
   * @param {object} [options]
   * @param {boolean} [options.toMenu=false] - Whether to transition to MENU instead of PLAYING.
   * @param {number} [options.levelIndex=0] - Sector index to load (must be unlocked).
   * @param {boolean} [options.showIntro=!toMenu] - Whether to display level intro modal.
   * @param {boolean} [options.preserveScore=false] - Whether to preserve completed earlier level scores.
   */
  reset({ toMenu = false, levelIndex = 0, showIntro = !toMenu, preserveScore = false } = {}) {
    const level = this.levelManager.loadLevel(levelIndex) || this.levelManager.reset();

    if (!preserveScore && level.id <= 1) {
      this.scoreManager.resetAll();
      this.runLevelStats.clear();
    } else if (!toMenu) {
      this.scoreManager.resetFromLevel(level.id);
      for (const id of [...this.runLevelStats.keys()]) {
        if (id >= level.id) {
          this.runLevelStats.delete(id);
        }
      }
    }

    this.player = new Player({
      startingResources: level.startingResources,
      maxResources: level.maxResources ?? level.startingResources,
      maxIntegrity: level.coreIntegrity ?? 100,
      initialScore: this.scoreManager.getTotalScore(),
    });

    this.network.loadTopology(level.topology);
    this.firewallManager.reset();
    this.enemyManager.loadWaves(level.waves, level.threatConfig);
    this.blockerManager.loadForLevel(level.blockerConfig, this.network);

    this.difficulty = level.difficultyLabel || this.config.defaultDifficulty;
    this.gameOverReason = null;
    this.levelTransition = null;
    this.awaitingLevelIntro = !toMenu && Boolean(showIntro && level.intro);
    this.deltaTime = 0;
    this.elapsedTime = 0;
    this.frameCount = 0;
    this.feedback = null;
    this.lastTimestamp = null;
    this.ui.clearFeedback();

    const targetState = toMenu ? GAME_STATES.MENU : GAME_STATES.PLAYING;
    this.timer.resetRun({
      timeLimit: level.timeLimitSeconds ?? null,
      startRunning: targetState === GAME_STATES.PLAYING && !this.awaitingLevelIntro,
    });
    this.stateManager.reset(targetState);

    this.eventBus.emit('game:reset', { level, state: targetState });
    this.syncUI();
  }

  /**
   * Retrieve the current game state.
   * @returns {string}
   */
  getState() {
    return this.stateManager.getState();
  }

  /**
   * Attempt a validated game state transition.
   * @param {string} nextState
   * @param {object} [payload]
   * @returns {boolean}
   */
  setState(nextState, payload = {}) {
    return this.stateManager.setState(nextState, payload);
  }

  /**
   * Start a new playthrough from the highest unlocked level (or Level 1).
   * @returns {boolean}
   */
  startGame() {
    if (!this.stateManager.is(GAME_STATES.MENU)) {
      return false;
    }
    const targetIndex = Math.max(0, this.levelManager.getUnlockedMaxLevel() - 1);
    return this.selectAndStartLevel(targetIndex);
  }

  /**
   * Attempt to select and launch a specific 0-based level index.
   * Prevents skipping locked levels and resets level-specific state cleanly.
   * @param {number} levelIndex
   * @returns {boolean}
   */
  selectAndStartLevel(levelIndex) {
    if (!Number.isInteger(levelIndex) || levelIndex < 0 || levelIndex >= this.levelManager.getLevelCount()) {
      return false;
    }

    if (!this.levelManager.isLevelUnlockedByIndex(levelIndex)) {
      const targetNumber = levelIndex + 1;
      this.showFeedback(
        `Level ${targetNumber} is locked — complete Level ${targetNumber - 1} to unlock`,
        'danger',
        1.8
      );
      return false;
    }

    this.reset({
      toMenu: false,
      levelIndex,
      showIntro: true,
      preserveScore: levelIndex > 0,
    });
    return true;
  }

  /**
   * Restart either the full campaign (after VICTORY) or retry the current sector cleanly
   * while preserving earlier completed campaign scores.
   */
  restartCurrentRun() {
    if (this.stateManager.is(GAME_STATES.VICTORY)) {
      this.reset({ toMenu: false, levelIndex: 0, showIntro: true, preserveScore: false });
      return;
    }
    const currentIndex = this.levelManager.currentIndex;
    this.reset({
      toMenu: false,
      levelIndex: currentIndex,
      showIntro: true,
      preserveScore: currentIndex > 0,
    });
  }

  /**
   * Return to the Level Selection Menu while preserving completed campaign progression & scores.
   * Discards incomplete in-progress level points so aborted attempts do not inflate Menu totals.
   */
  returnToMenu() {
    const currentLevel = this.levelManager.getCurrentLevel();
    if (currentLevel && !this.scoreManager.getLevelBreakdown(currentLevel.id).completed) {
      this.scoreManager.resetFromLevel(currentLevel.id);
      this.runLevelStats.delete(currentLevel.id);
    }
    this.reset({
      toMenu: true,
      levelIndex: this.levelManager.currentIndex,
      showIntro: false,
      preserveScore: true,
    });
  }

  /**
   * Restart the entire three-level campaign from Level 1 with clean active run state
   * while preserving all saved unlocks, best scores, and achievements in localStorage.
   * @returns {boolean}
   */
  playAgain() {
    this.reset({
      toMenu: false,
      levelIndex: 0,
      showIntro: true,
      preserveScore: false,
    });
    return true;
  }

  /**
   * Clear saved progression in localStorage and reset to Level 1 unlocked only.
   */
  resetCampaignProgression() {
    this.levelManager.resetProgression();
    this.scoreManager.resetAll();
    this.reset({ toMenu: true, levelIndex: 0, showIntro: false, preserveScore: false });
    this.showFeedback('Campaign progression reset — only Level 1 unlocked', 'cyan', 1.8);
  }

  /**
   * Dismiss the active level introduction overlay and begin active gameplay.
   * @returns {boolean}
   */
  beginLevelPlay() {
    if (!this.stateManager.is(GAME_STATES.PLAYING) || !this.awaitingLevelIntro) {
      return false;
    }
    this.awaitingLevelIntro = false;
    const level = this.levelManager.getCurrentLevel();
    this.levelTransition = {
      timer: 0.9,
      duration: 0.9,
      label: `SECTOR ${level.id}: ${level.name.toUpperCase()} // ONLINE`,
    };
    this.timer.start();
    this.eventBus.emit('level:started', { level: this.levelManager.getCurrentLevelNumber() });
    this.syncUI();
    return true;
  }

  /**
   * Pause gameplay if currently playing.
   * @returns {boolean}
   */
  pauseGame() {
    return this.setState(GAME_STATES.PAUSED);
  }

  /**
   * Resume gameplay if currently paused.
   * @returns {boolean}
   */
  resumeGame() {
    return this.setState(GAME_STATES.PLAYING);
  }

  /**
   * Toggle between PLAYING and PAUSED states.
   * @returns {boolean}
   */
  togglePause() {
    if (this.awaitingLevelIntro) {
      return false;
    }
    if (this.stateManager.is(GAME_STATES.PLAYING)) {
      return this.pauseGame();
    }
    if (this.stateManager.is(GAME_STATES.PAUSED)) {
      return this.resumeGame();
    }
    return false;
  }

  /**
   * Mark current level complete, transitioning to VICTORY if on the final level.
   * @returns {boolean}
   */
  completeLevel() {
    if (!this.stateManager.is(GAME_STATES.PLAYING)) {
      return false;
    }
    if (this.player.integrity <= 0 || !this.network.hasAliveCriticalNodes()) {
      return this.triggerGameOver('critical_nodes_destroyed');
    }

    this.enemyManager.stopSpawning();
    this.timer.stop();

    const level = this.levelManager.getCurrentLevel();
    const completionBonus = this.scoreManager.awardLevelCompletion(level.id, {
      nodes: this.network.nodes,
      unusedResources: this.player.resources,
    });
    this.player.setScore(this.scoreManager.getTotalScore());
    this.levelManager.markLevelCompleted(level.id, this.scoreManager.getLevelScore(level.id));

    // Record level survival telemetry for final Victory analytics
    const defenseNodes = this.network.nodes.filter((node) => node.type !== 'entry');
    const nodesSurvived = defenseNodes.filter((node) => !node.isDestroyed()).length;
    const criticalNodes = this.network.getCriticalNodes();
    const criticalSurvived = criticalNodes.filter((node) => !node.isDestroyed()).length;
    this.runLevelStats.set(level.id, {
      nodesSurvived,
      nodesTotal: defenseNodes.length,
      criticalSurvived,
      criticalTotal: criticalNodes.length,
      integrity: this.player.integrity,
    });

    if (completionBonus > 0) {
      this.showFeedback(
        `Sector ${level.id} secured! +${completionBonus} pts (Clear + Node Health + Unused Units)`,
        'cyan',
        2.4
      );
    }

    if (this.levelManager.hasNextLevel()) {
      return this.setState(GAME_STATES.LEVEL_COMPLETE, {
        completedLevel: this.levelManager.getCurrentLevelNumber(),
      });
    }

    const victoryStats = this.getCampaignVictoryStats();
    this.levelManager.recordCampaignVictory({
      totalScore: this.scoreManager.getTotalScore(),
      completionSeconds: this.timer.getElapsedTime(),
      rank: victoryStats.rating.rank,
    });

    return this.setState(GAME_STATES.VICTORY, {
      completedLevel: this.levelManager.getCurrentLevelNumber(),
    });
  }

  /**
   * Aggregate active-run survival metrics and performance rating across completed levels.
   * @returns {object}
   */
  getCampaignVictoryStats() {
    let nodesSurvived = 0;
    let nodesTotal = 0;
    let criticalSurvived = 0;
    let criticalTotal = 0;
    let integritySum = 0;

    for (const entry of this.runLevelStats.values()) {
      nodesSurvived += entry.nodesSurvived;
      nodesTotal += entry.nodesTotal;
      criticalSurvived += entry.criticalSurvived;
      criticalTotal += entry.criticalTotal;
      integritySum += entry.integrity;
    }

    const levelsCompletedInRun = this.runLevelStats.size;
    const nodeSurvivalRate = nodesTotal > 0 ? nodesSurvived / nodesTotal : 1;
    const averageIntegrity =
      levelsCompletedInRun > 0 ? Math.round(integritySum / levelsCompletedInRun) : this.player.integrity;
    const threatsNeutralized = this.scoreManager
      .getAllLevelBreakdowns()
      .reduce((sum, item) => sum + item.preventedCount, 0);

    const totalScore = this.scoreManager.getTotalScore();
    const rating = calculatePerformanceRating({
      totalScore,
      nodeSurvivalRate,
      integrityRate: averageIntegrity / 100,
      levelsCompleted: Math.max(levelsCompletedInRun, this.levelManager.completedLevels.size),
    });

    return {
      nodesSurvived,
      nodesTotal,
      nodeSurvivalPercent: Math.round(nodeSurvivalRate * 100),
      criticalSurvived,
      criticalTotal,
      averageIntegrity,
      threatsNeutralized,
      levelsCompletedInRun,
      persistentCompletedCount: this.levelManager.completedLevels.size,
      totalLevels: this.levelManager.getLevelCount(),
      rating,
      campaignCompletions: this.levelManager.campaignCompletions,
      bestCampaignScore: Math.max(totalScore, this.levelManager.bestCampaignScore),
      bestRank: this.levelManager.bestRank || rating.rank,
      bestCompletionSeconds: this.levelManager.bestCompletionSeconds,
    };
  }

  /**
   * Advance from LEVEL_COMPLETE to the next sector and resume PLAYING.
   * @returns {boolean}
   */
  advanceLevel() {
    if (!this.stateManager.is(GAME_STATES.LEVEL_COMPLETE)) {
      return false;
    }

    const next = this.levelManager.nextLevel();
    if (!next) {
      return this.triggerVictory();
    }

    this.gameOverReason = null;
    this.levelTransition = null;
    this.feedback = null;
    this.lastTimestamp = null;
    this.ui.clearFeedback();
    this.difficulty = next.difficultyLabel || this.config.defaultDifficulty;
    this.awaitingLevelIntro = Boolean(next.intro);
    this.player.configureForLevel({
      startingResources: next.startingResources,
      maxResources: next.maxResources ?? next.startingResources,
      maxIntegrity: next.coreIntegrity ?? 100,
    });

    this.network.loadTopology(next.topology);
    this.firewallManager.reset();
    this.enemyManager.loadWaves(next.waves, next.threatConfig);
    this.blockerManager.loadForLevel(next.blockerConfig, this.network);
    this.player.setScore(this.scoreManager.getTotalScore());
    this.timer.configureLevel({
      timeLimit: next.timeLimitSeconds ?? null,
      startRunning: !this.awaitingLevelIntro,
    });

    return this.setState(GAME_STATES.PLAYING, { level: next.id });
  }

  /**
   * Transition to GAME_OVER from active play.
   * @param {'integrity_lost' | 'critical_nodes_destroyed' | 'timer_expired'} [reason='integrity_lost']
   * @returns {boolean}
   */
  triggerGameOver(reason = 'integrity_lost') {
    if (!this.stateManager.canTransition(GAME_STATES.GAME_OVER)) {
      return false;
    }
    this.gameOverReason = reason;
    this.enemyManager.stopSpawning();
    this.timer.stop();
    return this.setState(GAME_STATES.GAME_OVER, { reason });
  }

  /**
   * Transition to VICTORY from PLAYING or LEVEL_COMPLETE.
   * @returns {boolean}
   */
  triggerVictory() {
    if (!this.stateManager.canTransition(GAME_STATES.VICTORY)) {
      return false;
    }
    this.enemyManager.stopSpawning();
    this.timer.stop();
    return this.setState(GAME_STATES.VICTORY);
  }

  /**
   * Handle keyboard confirm action based on active state.
   */
  handleConfirmInput() {
    const state = this.getState();
    if (state === GAME_STATES.MENU) {
      this.startGame();
    } else if (state === GAME_STATES.PLAYING && this.awaitingLevelIntro) {
      this.beginLevelPlay();
    } else if (state === GAME_STATES.PLAYING && this.enemyManager.isAwaitingLaunch()) {
      this.launchCurrentWave();
    } else if (state === GAME_STATES.LEVEL_COMPLETE) {
      this.advanceLevel();
    } else if (state === GAME_STATES.GAME_OVER) {
      this.restartCurrentRun();
    } else if (state === GAME_STATES.VICTORY) {
      this.reset({ toMenu: false, levelIndex: 0, showIntro: true, preserveScore: false });
    }
  }

  /**
   * Launch incoming threat waves after calm preparation on levels requiring confirmation.
   * @returns {boolean}
   */
  launchCurrentWave() {
    if (!this.stateManager.is(GAME_STATES.PLAYING) || this.awaitingLevelIntro) {
      return false;
    }
    if (!this.enemyManager.launchWaves()) {
      return false;
    }
    this.showFeedback('Threat waves launched — firewalls engaged', 'cyan', 1.6);
    this.eventBus.emit('wave:launched', { level: this.levelManager.getCurrentLevelNumber() });
    this.syncUI();
    return true;
  }

  /**
   * Display temporary visual feedback for invalid or notable player actions.
   * @param {string} message
   * @param {'danger' | 'cyan'} [tone='danger']
   * @param {number} [duration=1.8]
   * @param {import('./network.js').NetworkNode | null} [node=null]
   */
  showFeedback(message, tone = 'danger', duration = 1.8, node = null) {
    this.feedback = { message, tone, timer: duration, duration };
    if (node) {
      node.triggerInvalidFlash(0.5);
    }
    this.ui.showActionFeedback(message, tone, Math.round(duration * 1000));
    this.eventBus.emit('action:invalid', { message, tone, node });
  }

  /**
   * Verify whether board interaction is allowed in the current state.
   * Prevents interaction when paused, in menu, or after game over/victory.
   * @returns {boolean}
   */
  canInteractWithBoard() {
    if (this.stateManager.is(GAME_STATES.PLAYING) && !this.awaitingLevelIntro) {
      return true;
    }
    if (this.stateManager.is(GAME_STATES.PAUSED)) {
      this.showFeedback('Simulation paused — resume to interact', 'danger', 1.4);
    }
    return false;
  }

  /**
   * Synchronize Player selection state and HUD after any node selection change.
   * @param {import('./network.js').NetworkNode | null} selectedNode
   */
  commitNodeSelection(selectedNode) {
    this.player.setSelectedNodeId(selectedNode ? selectedNode.id : null);
    if (selectedNode) {
      this.eventBus.emit('node:selected', { node: selectedNode });
    } else {
      this.eventBus.emit('node:cleared');
    }
  }

  /**
   * Handle pointer click in logical Canvas coordinates during active play.
   * Supports selecting, toggling/deselecting, and rejecting destroyed nodes with feedback.
   * @param {number} x
   * @param {number} y
   */
  handleCanvasClick(x, y) {
    if (!this.canInteractWithBoard()) return;

    const hitNode = this.network.getNodeAt(x, y);
    if (hitNode && !hitNode.canSelect()) {
      this.showFeedback(`Node "${hitNode.label}" is destroyed and cannot be selected`, 'danger', 1.8, hitNode);
      this.eventBus.emit('node:selectionRejected', { node: hitNode, reason: 'destroyed' });
      return;
    }

    const selectedNode = this.network.selectNodeAt(x, y, { toggle: true });
    this.commitNodeSelection(selectedNode);
  }

  /**
   * Cycle selection forward or backward across active nodes via keyboard.
   * @param {number} step
   */
  selectAdjacentNode(step) {
    if (!this.canInteractWithBoard()) return;

    const selectedNode = this.network.selectAdjacentNode(step);
    if (!selectedNode) {
      this.showFeedback('No active network nodes available to select', 'danger', 1.5);
      return;
    }
    this.commitNodeSelection(selectedNode);
  }

  /**
   * Select or toggle a node by 0-based index via keyboard number keys (1-9).
   * @param {number} index
   */
  selectNodeByIndex(index) {
    if (!this.canInteractWithBoard()) return;

    const result = this.network.selectNodeByIndex(index, { toggle: true });
    if (result.status === 'invalid') {
      if (result.reason === 'destroyed' && result.node) {
        this.showFeedback(
          `Node "${result.node.label}" is destroyed and cannot be selected`,
          'danger',
          1.8,
          result.node
        );
        this.eventBus.emit('node:selectionRejected', { node: result.node, reason: 'destroyed' });
      } else {
        this.showFeedback(`No node exists at slot ${index + 1}`, 'danger', 1.4);
      }
      return;
    }

    this.commitNodeSelection(result.node);
  }

  /**
   * Clear any active node selection via keyboard.
   */
  deselectCurrentNode() {
    if (!this.canInteractWithBoard()) return;
    if (!this.network.getSelectedNode()) return;

    this.network.clearSelection();
    this.commitNodeSelection(null);
  }

  /**
   * Allocate firewall resources to deploy or upgrade defense on the selected node.
   * @returns {boolean}
   */
  allocateFirewallToSelectedNode() {
    if (!this.canInteractWithBoard()) return false;

    const selectedNode = this.network.getSelectedNode();
    if (!selectedNode) {
      this.showFeedback('Select an active network node before allocating a firewall', 'danger', 1.6);
      return false;
    }

    if (!selectedNode.canSelect()) {
      this.showFeedback(
        `Node "${selectedNode.label}" is destroyed and cannot be defended`,
        'danger',
        1.8,
        selectedNode
      );
      return false;
    }

    const existing = this.firewallManager.getByNodeId(selectedNode.id);
    if (existing) {
      if (!existing.canUpgrade()) {
        this.showFeedback(
          `Firewall on "${selectedNode.label}" is already at max level`,
          'danger',
          1.5,
          selectedNode
        );
        return false;
      }

      if (!this.player.spendResources(FIREWALL_CONFIG.upgradeCost)) {
        this.showFeedback(
          `Need ${FIREWALL_CONFIG.upgradeCost} firewall units to upgrade`,
          'danger',
          1.6,
          selectedNode
        );
        return false;
      }

      existing.upgrade();
      selectedNode.setFirewallDefense(existing.strength);
      selectedNode.triggerAllocationFlash(0.55);
      this.showFeedback(
        `Firewall upgraded to Lv.${existing.level} on ${selectedNode.label} (DEF ${selectedNode.getDefenseValue()}, ${existing.dps} DPS)`,
        'cyan',
        1.5
      );
      this.eventBus.emit('firewall:upgraded', { firewall: existing, node: selectedNode });
      this.syncUI();
      return true;
    }

    if (!this.player.spendResources(FIREWALL_CONFIG.deployCost)) {
      this.showFeedback(
        `Need ${FIREWALL_CONFIG.deployCost} firewall units to deploy firewall`,
        'danger',
        1.6,
        selectedNode
      );
      return false;
    }

    const firewall = this.firewallManager.deploy(selectedNode.id);
    if (!firewall) return false;

    selectedNode.attachFirewall(firewall.id, firewall.strength);
    selectedNode.triggerAllocationFlash(0.55);
    this.showFeedback(
      `Firewall Lv.${firewall.level} deployed on ${selectedNode.label} (DEF ${selectedNode.getDefenseValue()}, ${firewall.dps} DPS)`,
      'cyan',
      1.5
    );
    this.eventBus.emit('firewall:deployed', { firewall, node: selectedNode });
    this.syncUI();
    return true;
  }

  /**
   * Decrease firewall allocation by one level (or remove at Lv.1) and refund units
   * so players can redistribute resources across active nodes.
   * @returns {boolean}
   */
  decreaseFirewallAllocation() {
    if (!this.canInteractWithBoard()) return false;

    const selectedNode = this.network.getSelectedNode();
    if (!selectedNode) {
      this.showFeedback('Select a protected node to reclaim firewall units', 'danger', 1.6);
      return false;
    }

    const result = this.firewallManager.downgradeOrRemove(selectedNode.id);
    if (!result) {
      this.showFeedback(`No firewall allocated on "${selectedNode.label}"`, 'danger', 1.5, selectedNode);
      return false;
    }

    const restored = this.player.refundResources(result.refund, result.releasedUnits);

    if (result.action === 'downgraded') {
      selectedNode.setFirewallDefense(result.firewall.strength);
      this.showFeedback(
        `Decreased ${selectedNode.label} to Lv.${result.firewall.level} (DEF ${selectedNode.getDefenseValue()}, +${restored} units)`,
        'cyan',
        1.6
      );
      this.eventBus.emit('firewall:downgraded', {
        firewall: result.firewall,
        node: selectedNode,
        refundedUnits: restored,
      });
    } else {
      selectedNode.detachFirewall();
      this.showFeedback(
        `Removed firewall from ${selectedNode.label} (DEF ${selectedNode.getDefenseValue()}, +${restored} units)`,
        'cyan',
        1.6
      );
      this.eventBus.emit('firewall:removed', {
        firewall: result.firewall,
        node: selectedNode,
        refundedUnits: restored,
      });
    }

    this.syncUI();
    return true;
  }

  /**
   * Remove all allocated firewall units from the selected node and refund them.
   * @returns {boolean}
   */
  removeFirewallFromSelectedNode() {
    if (!this.canInteractWithBoard()) return false;

    const selectedNode = this.network.getSelectedNode();
    if (!selectedNode) {
      this.showFeedback('Select a protected node to remove its firewall', 'danger', 1.6);
      return false;
    }

    const existing = this.firewallManager.getByNodeId(selectedNode.id);
    if (!existing) {
      this.showFeedback(`No firewall allocated on "${selectedNode.label}"`, 'danger', 1.5, selectedNode);
      return false;
    }

    const removed = this.firewallManager.removeForNode(selectedNode.id);
    if (!removed) return false;

    selectedNode.detachFirewall();
    const refund = removed.getRefundAmount();
    const restored = this.player.refundResources(refund, removed.investedUnits);

    this.showFeedback(
      `Removed firewall from ${selectedNode.label} (+${restored} units)`,
      'cyan',
      1.5
    );
    this.eventBus.emit('firewall:removed', {
      firewall: removed,
      node: selectedNode,
      refundedUnits: restored,
    });
    this.syncUI();
    return true;
  }

  /**
   * Update node hover state and pointer cursor during active play.
   * @param {number} x
   * @param {number} y
   */
  handleCanvasHover(x, y) {
    if (!this.stateManager.is(GAME_STATES.PLAYING) || this.awaitingLevelIntro) {
      this.clearCanvasHover();
      return;
    }

    const hoveredNode = this.network.hoverNodeAt(x, y);
    this.canvas.style.cursor = hoveredNode ? 'pointer' : 'default';
  }

  /**
   * Clear node hover highlight and restore default Canvas cursor.
   */
  clearCanvasHover() {
    this.network.clearHover();
    if (this.canvas) {
      this.canvas.style.cursor = 'default';
    }
  }

  /**
   * Compute network operational status summary for the HUD indicator.
   * @returns {{ label: string, tone: string }}
   */
  getNetworkStatus() {
    const state = this.getState();
    if (state === GAME_STATES.GAME_OVER) {
      return { label: 'CORE BREACH', tone: 'danger' };
    }

    const hasUnderAttack = this.network.nodes.some(
      (node) => node.getState() === NODE_STATES.UNDER_ATTACK
    );
    if (hasUnderAttack) {
      return { label: 'UNDER ATTACK', tone: 'danger' };
    }

    const hasDegraded =
      this.player.integrity < this.player.maxIntegrity ||
      this.network.nodes.some((node) => {
        const nodeState = node.getState();
        return nodeState === NODE_STATES.DAMAGED || nodeState === NODE_STATES.DESTROYED;
      });
    if (hasDegraded) {
      return { label: 'DEGRADED', tone: 'amber' };
    }

    if (state === GAME_STATES.PLAYING) {
      return this.firewallManager.firewalls.length > 0
        ? { label: 'FORTIFIED', tone: 'cyan' }
        : { label: 'ONLINE', tone: 'cyan' };
    }

    if (state === GAME_STATES.VICTORY || state === GAME_STATES.LEVEL_COMPLETE) {
      return { label: 'SECURED', tone: 'cyan' };
    }

    return { label: 'STANDBY', tone: 'muted' };
  }

  /**
   * Apply mitigated or unmitigated threat damage to a node, respecting repeat-damage rules.
   * @param {import('./enemies.js').CyberThreat} threat
   * @param {import('./network.js').NetworkNode} node
   * @param {number} [alertDuration=0.75]
   * @returns {number} Actual damage applied.
   */
  applyThreatDamageToNode(threat, node, alertDuration = 0.75, { deferGameOver = false } = {}) {
    if (!threat || !node || !threat.isAlive() || node.isDestroyed()) {
      return 0;
    }
    if (!threat.canDamageNode(node.id)) {
      return 0;
    }

    threat.markNodeDamaged(node.id);
    const { damage, blockedDamage, mitigated } = this.firewallManager.resolveNodeDamage(
      node,
      threat.attackStrength
    );
    if (mitigated) {
      node.triggerShieldHit(0.45);
    }

    node.takeDamage(damage);
    node.triggerDamageFeedback(damage, 0.65);
    node.setUnderAttack(true, alertDuration);

    const levelId = this.levelManager.getCurrentLevelNumber();
    if (node.isDestroyed()) {
      this.scoreManager.applyNodeDestroyedPenalty(levelId, node);
      if (node.critical && node.type !== 'core') {
        this.player.takeDamage(30);
        this.showFeedback(
          `CRITICAL NODE LOST: ${node.label} breached — Core Integrity -30%!`,
          'danger',
          2.2,
          node
        );
      }
      const lostFirewall = this.firewallManager.removeForNode(node.id);
      if (lostFirewall) {
        this.player.releaseLostAllocation(lostFirewall.investedUnits);
      }
      if (this.player.getSelectedNodeId() === node.id) {
        this.commitNodeSelection(null);
      }
      this.eventBus.emit('node:destroyed', { node, threat });

      if (!deferGameOver && (this.player.integrity <= 0 || this.network.areAllCriticalNodesDestroyed())) {
        this.triggerGameOver(
          this.network.areAllCriticalNodesDestroyed()
            ? 'critical_nodes_destroyed'
            : 'integrity_lost'
        );
      }
    } else if (node.type !== 'core') {
      if (mitigated && blockedDamage > 0) {
        this.scoreManager.awardNodeDefense(levelId, threat, node, blockedDamage);
        this.audioManager.play(SOUND_EFFECTS.DEFENSE_SUCCESS);
      } else {
        this.audioManager.play(SOUND_EFFECTS.ATTACK_IMPACT);
        if (!mitigated) {
          this.scoreManager.applyFailedDefensePenalty(levelId, {
            key: `unmitigatedHit:${threat.id}:${node.id}`,
            amount: SCORE_RULES.unmitigatedHitPenalty,
            reason: 'unmitigated_hit',
          });
        }
      }
    } else if (damage > 0) {
      this.audioManager.play(SOUND_EFFECTS.ATTACK_IMPACT);
    }

    this.player.setScore(this.scoreManager.getTotalScore());
    return damage;
  }

  /**
   * Resolve a detected collision between an active threat and a network node.
   * @param {{ threat: import('./enemies.js').CyberThreat, node: import('./network.js').NetworkNode, isCore?: boolean, isFinalTarget?: boolean }} payload
   */
  handleThreatCollision({ threat, node, isCore = false, isFinalTarget = false } = {}) {
    if (!this.stateManager.is(GAME_STATES.PLAYING)) return;
    if (!threat || !node || !threat.isAlive() || node.isDestroyed()) return;

    if (isCore) {
      this.handleThreatReachedCore(threat, node);
      threat.deactivate('core');
      return;
    }

    this.applyThreatDamageToNode(threat, node, 0.75);
    if (isFinalTarget) {
      threat.deactivate('resolved');
    }
    this.syncUI();
  }

  /**
   * Handle a threat attacking an intermediate network node.
   * @param {import('./enemies.js').CyberThreat} threat
   * @param {import('./network.js').NetworkNode | null} node
   */
  handleThreatAttackNode(threat, node) {
    if (!this.stateManager.is(GAME_STATES.PLAYING) || !threat || !node) return;
    if (!threat.canDamageNode(node.id)) return;

    this.applyThreatDamageToNode(threat, node, 0.75);
    this.syncUI();
  }

  /**
   * Handle a cyber threat reaching the target core node, preventing duplicate damage.
   * @param {import('./enemies.js').CyberThreat} threat
   * @param {import('./network.js').NetworkNode | null} node
   */
  handleThreatReachedCore(threat, node) {
    if (!this.stateManager.is(GAME_STATES.PLAYING) || !threat) return;
    if (threat.coreDamageApplied || (node && !threat.canDamageNode(node.id))) return;

    threat.coreDamageApplied = true;
    const damage = node
      ? this.applyThreatDamageToNode(threat, node, 0.9, { deferGameOver: true })
      : threat.attackStrength;

    const levelId = this.levelManager.getCurrentLevelNumber();
    this.scoreManager.applyFailedDefensePenalty(levelId, {
      key: `coreBreach:${threat.id}`,
      amount: SCORE_RULES.coreBreachPenalty,
      reason: 'core_breach',
    });

    this.player.takeDamage(damage);
    this.player.setScore(this.scoreManager.getTotalScore());
    threat.deactivate('core');
    this.syncUI();

    if (this.player.integrity <= 0 || this.network.areAllCriticalNodesDestroyed()) {
      this.triggerGameOver(
        this.network.areAllCriticalNodesDestroyed() ? 'critical_nodes_destroyed' : 'integrity_lost'
      );
    }
  }

  /**
   * Record a successfully neutralized threat and update HUD metrics.
   * @param {import('./enemies.js').CyberThreat} threat
   */
  handleThreatNeutralized(threat) {
    if (!this.stateManager.is(GAME_STATES.PLAYING) || !threat) return;

    const levelId = this.levelManager.getCurrentLevelNumber();
    const awarded = this.scoreManager.awardAttackPrevented(levelId, threat);
    if (awarded > 0) {
      this.audioManager.play(SOUND_EFFECTS.DEFENSE_SUCCESS);
      this.player.recordDefendedAttack(0, 5);
      this.player.setScore(this.scoreManager.getTotalScore());
      this.syncUI();
    }
  }

  /**
   * Synchronize HUD, control panel, and overlay UI with current game state.
   */
  syncUI() {
    const level = this.levelManager.getCurrentLevel();
    const selectedNode = this.network.getSelectedNode();
    const selectedFirewall = selectedNode
      ? this.firewallManager.getByNodeId(selectedNode.id) || null
      : null;

    const activeNodesCount = this.network.nodes.filter((node) => !node.isDestroyed()).length;
    const totalNodesCount = this.network.nodes.length;
    const introMeta = level.intro
      ? [
          `Difficulty: ${level.difficultyLabel || this.difficulty}`,
          `Timer: ${level.timeLimitSeconds ? `${level.timeLimitSeconds}s` : 'Unlimited'}`,
          `Blockers: ${level.blockerConfig?.enabled ? level.blockerConfig.blockers.length : 'None'}`,
          `Resources: ${level.startingResources} units`,
        ]
      : null;

    this.ui.update({
      title: this.config.title,
      score: this.scoreManager.getTotalScore(),
      levelScore: this.scoreManager.getLevelScore(level.id),
      scoreBreakdown: this.scoreManager.getAllLevelBreakdowns(),
      defendedAttacks: this.player.defendedAttacks,
      integrity: this.player.integrity,
      resources: this.player.resources,
      maxResources: this.player.maxResources,
      timerSeconds: this.timer.getElapsedTime(),
      remainingSeconds: this.timer.getRemainingTime(),
      activeNodesCount,
      totalNodesCount,
      incomingThreats: this.enemyManager.getIncomingThreatCount(),
      objectiveProgress: this.enemyManager.getObjectiveProgress(),
      level: level.id,
      totalLevels: this.levelManager.getLevelCount(),
      levelName: level.name,
      difficulty: level.difficultyLabel || this.difficulty,
      networkStatus: this.getNetworkStatus(),
      selectedNode,
      selectedFirewall,
      awaitingLevelIntro: this.awaitingLevelIntro,
      levelIntro: level.intro || null,
      introMeta,
      progressionSummaries: this.levelManager.getProgressionSummaries(),
      unlockedMaxLevel: this.levelManager.getUnlockedMaxLevel(),
      campaignStats: this.getCampaignVictoryStats(),
      awaitingWaveLaunch: this.enemyManager.isAwaitingLaunch(),
      audioMuted: this.audioManager.isMuted(),
      audioVolume: this.audioManager.getMasterVolume(),
      gameOverReason: this.gameOverReason,
      status: this.getState(),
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
   * Tear down loop, resize observers, DOM event listeners, and internal EventBus subscribers.
   */
  destroy() {
    this.stop();
    this.unbindResizeListeners();
    this.inputManager.destroy();
    this.audioManager.destroy();
    this.ui.destroy();
    this.unbindEvents();
    this.eventBus.clear();
  }

  /**
   * Main animation frame callback computing delta time and separating update/render.
   * Clears rafId before rescheduling to guarantee at most one active animation frame loop.
   * @param {number} timestamp
   */
  loop(timestamp) {
    this.rafId = null;
    if (!this.running) {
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

    if (this.running && this.rafId === null) {
      this.rafId = requestAnimationFrame(this._boundLoop);
    }
  }

  /**
   * Advance simulation subsystems only while in PLAYING state.
   * @param {number} deltaTime
   */
  update(deltaTime) {
    this.elapsedTime += deltaTime;
    this.frameCount += 1;

    if (this.feedback) {
      this.feedback.timer = Math.max(0, this.feedback.timer - deltaTime);
      if (this.feedback.timer === 0) {
        this.feedback = null;
      }
    }

    if (this.levelTransition) {
      this.levelTransition.timer = Math.max(0, this.levelTransition.timer - deltaTime);
      if (this.levelTransition.timer === 0) {
        this.levelTransition = null;
      }
    }

    if (!this.stateManager.is(GAME_STATES.PLAYING) || this.awaitingLevelIntro) {
      return;
    }

    const timerResult = this.timer.update(deltaTime);
    if (timerResult.tickChanged) {
      this.ui.updateTimers(this.timer.getElapsedTime(), this.timer.getRemainingTime());
    }

    const networkAlertExpired = this.network.update(deltaTime);
    this.firewallManager.update(deltaTime, this.network, this.enemyManager);
    this.blockerManager.update(deltaTime, this.enemyManager);
    this.enemyManager.update(deltaTime, this.network);

    if (networkAlertExpired && this.stateManager.is(GAME_STATES.PLAYING)) {
      this.syncUI();
    }

    if (!this.stateManager.is(GAME_STATES.PLAYING)) {
      return;
    }

    if (this.player.integrity <= 0 || this.network.areAllCriticalNodesDestroyed()) {
      this.triggerGameOver(
        this.network.areAllCriticalNodesDestroyed() ? 'critical_nodes_destroyed' : 'integrity_lost'
      );
      return;
    }

    if (this.enemyManager.areAllWavesCleared() && this.network.hasAliveCriticalNodes()) {
      this.completeLevel();
      return;
    }

    if (timerResult.expired || this.timer.isExpired()) {
      this.triggerGameOver('timer_expired');
    }
  }

  /**
   * Render cached cyber background, network topology, subsystems, and status overlay.
   */
  render() {
    const { ctx, canvas, logicalWidth, logicalHeight } = this;
    if (!ctx) return;

    const scaleX = logicalWidth > 0 ? canvas.width / logicalWidth : 1;
    const scaleY = logicalHeight > 0 ? canvas.height / logicalHeight : 1;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    ctx.clearRect(0, 0, logicalWidth, logicalHeight);

    if (this.backgroundLayer) {
      ctx.drawImage(this.backgroundLayer, 0, 0, logicalWidth, logicalHeight);
    } else {
      ctx.fillStyle = COLORS.background;
      ctx.fillRect(0, 0, logicalWidth, logicalHeight);
      this.drawGrid();
    }

    drawBackgroundAmbient(ctx, logicalWidth, logicalHeight, this.elapsedTime);

    this.network.render(ctx, this.elapsedTime);
    this.firewallManager.render(ctx, this.elapsedTime, this.network);
    this.blockerManager.render(ctx, this.elapsedTime);
    this.enemyManager.render(ctx, this.elapsedTime);

    drawLevelTransition(ctx, logicalWidth, logicalHeight, this.levelTransition);
    drawEndStateCanvasEffect(ctx, logicalWidth, logicalHeight, this.getState(), this.elapsedTime);
    this.renderStatusBanner(ctx);
    drawTrainingBanner(ctx, logicalWidth, this.getTrainingBanner());
    drawFeedbackBanner(ctx, logicalWidth, logicalHeight, this.feedback);
  }

  /**
   * Build step-by-step training guidance for Level 1 or live objective banners for later sectors.
   * Reuses an internal banner object to avoid per-frame allocations during rendering.
   * Returns null when the introduction overlay is active or outside PLAYING state.
   * @returns {{ tag: string, text: string, tone: 'cyan' | 'amber' } | null}
   */
  getTrainingBanner() {
    const level = this.levelManager.getCurrentLevel();
    if (!level || !this.stateManager.is(GAME_STATES.PLAYING) || this.awaitingLevelIntro) {
      return null;
    }

    const banner = this._trainingBanner;

    if (level.id === 1) {
      const selectedNode = this.network.getSelectedNode();
      const hasFirewall = this.firewallManager.firewalls.length > 0;
      const awaitingLaunch = this.enemyManager.isAwaitingLaunch();

      if (awaitingLaunch) {
        if (!selectedNode && !hasFirewall) {
          banner.tag = 'TRAINING 1/3';
          banner.text = 'Click any node (e.g. Switch-01 or Relay-N) or press ← / → to select it.';
          banner.tone = 'cyan';
          return banner;
        }
        if (selectedNode && !hasFirewall) {
          banner.tag = 'TRAINING 2/3';
          banner.text = `Click "+ Allocate (25)" below (or press F) to shield ${selectedNode.label}.`;
          banner.tone = 'cyan';
          return banner;
        }
        banner.tag = 'TRAINING 3/3';
        banner.text = 'Shields reduce damage & fire beams! Press "Launch Wave" (or Space) when ready.';
        banner.tone = 'amber';
        return banner;
      }

      const obj = this.enemyManager.getObjectiveProgress(this._objectiveCache);
      banner.tag = 'OBJECTIVE';
      banner.text = `Protect Core-Vault against Basic Threats (${obj.clearedThreats}/${obj.totalThreats} cleared · Wave ${obj.currentWave}/${obj.totalWaves})`;
      banner.tone = 'cyan';
      return banner;
    }

    const obj = this.enemyManager.getObjectiveProgress(this._objectiveCache);
    const remaining = this.timer.getRemainingTime();
    const lowTime = remaining !== null && remaining <= 20;

    if (level.id === 2) {
      banner.tag = 'LEVEL 2 OBJECTIVE';
      banner.text = `Contain simultaneous Fast & Heavy attacks (${obj.clearedThreats}/${obj.totalThreats} cleared · Wave ${obj.currentWave}/${obj.totalWaves}) · Redistribute (-/+)`;
      banner.tone = lowTime ? 'amber' : 'cyan';
      return banner;
    }

    if (level.id === 3) {
      const criticalCounts = this.network.getCriticalNodeCounts();
      if (this.enemyManager.isFinalWaveActive()) {
        banner.tag = 'FINAL WAVE';
        banner.text = `Repel Final Assault (${obj.clearedThreats}/${obj.totalThreats} cleared) · Critical Nodes: ${criticalCounts.alive}/${criticalCounts.total}`;
        banner.tone = 'amber';
        return banner;
      }
      banner.tag = 'FINAL OBJECTIVE';
      banner.text = `Protect Critical Nodes (${criticalCounts.alive}/${criticalCounts.total}) · Wave ${obj.currentWave}/${obj.totalWaves} (${obj.clearedThreats}/${obj.totalThreats} threats)`;
      banner.tone = lowTime ? 'amber' : 'cyan';
      return banner;
    }

    banner.tag = `LEVEL ${level.id} OBJECTIVE`;
    banner.text = `Protect ${level.name} (${obj.clearedThreats}/${obj.totalThreats} cleared · Wave ${obj.currentWave}/${obj.totalWaves})`;
    banner.tone = lowTime ? 'amber' : 'cyan';
    return banner;
  }

  /**
   * Render subtle tactical background grid lines using reusable renderer helper.
   */
  drawGrid() {
    const { ctx, logicalWidth, logicalHeight } = this;
    if (!ctx) return;
    drawBackgroundGrid(ctx, logicalWidth, logicalHeight);
  }

  /**
   * Render subtle engine status and loop telemetry on the Canvas with bounded non-overlapping zones.
   * @param {CanvasRenderingContext2D} ctx
   */
  renderStatusBanner(ctx) {
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 2.5);
    const level = this.levelManager.getCurrentLevel();
    const state = this.getState();
    const phaseTag =
      state === GAME_STATES.PLAYING && this.enemyManager.isAwaitingLaunch()
        ? ' // PREP PHASE'
        : '';
    const blockerTag = this.blockerManager.areBlockersEnabled()
      ? ` // BLOCKERS: ${this.blockerManager.getActiveBlockers().length}`
      : '';

    const inspectedNode = this.network.getSelectedNode() || this.network.getHoveredNode();
    const hasRightBadge = Boolean(inspectedNode && state === GAME_STATES.PLAYING);
    const leftMaxWidth = hasRightBadge ? this.logicalWidth * 0.52 : this.logicalWidth - 76;
    const rightMaxWidth = this.logicalWidth * 0.39;

    ctx.save();
    ctx.fillStyle = COLORS.muted;
    ctx.font = '600 13px ui-monospace, "Cascadia Code", Consolas, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `${this.config.title.toUpperCase()} // SECTOR ${level.id}: ${level.name.toUpperCase()} // ${state}${phaseTag}${blockerTag}`,
      44,
      38,
      leftMaxWidth
    );

    ctx.beginPath();
    ctx.arc(32, 34, 4, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0, 229, 255, ${(0.35 + pulse * 0.65).toFixed(2)})`;
    ctx.fill();

    if (hasRightBadge && inspectedNode) {
      const nodeState = inspectedNode.getState().replace('_', ' ').toUpperCase();
      const prefix = inspectedNode.selected ? 'SELECTED' : 'TARGET';
      ctx.fillStyle = COLORS.cyan;
      ctx.textAlign = 'right';
      ctx.fillText(
        `${prefix}: ${inspectedNode.label} [${nodeState} | HP ${inspectedNode.health}/${inspectedNode.maxHealth} | DEF ${inspectedNode.getDefenseValue()}]`,
        this.logicalWidth - 32,
        38,
        rightMaxWidth
      );
    }

    ctx.restore();
  }
}
