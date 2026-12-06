export const REQUIRED_LEVEL_COUNT = 3;

/**
 * Static sector/level definitions for Cyber Defense (exactly 3 levels).
 */
export const LEVELS = Object.freeze([
  {
    id: 1,
    name: 'Perimeter Gateway',
    description: 'Defend the outer gateway against initial intrusion probes.',
    startingResources: 100,
    coreIntegrity: 100,
    difficultyMultiplier: 1.0,
    topology: {
      nodes: [
        { id: 'entry-1', label: 'Ingress-A', x: 180, y: 360, type: 'entry', maxHealth: 100 },
        { id: 'relay-1', label: 'Relay-N', x: 520, y: 220, type: 'relay', maxHealth: 100 },
        { id: 'relay-2', label: 'Relay-S', x: 520, y: 500, type: 'relay', maxHealth: 100 },
        { id: 'relay-3', label: 'Switch-01', x: 840, y: 360, type: 'relay', maxHealth: 120 },
        { id: 'core-1', label: 'Core-Vault', x: 1100, y: 360, type: 'core', maxHealth: 150 },
      ],
      links: [
        ['entry-1', 'relay-1'],
        ['entry-1', 'relay-2'],
        ['relay-1', 'relay-3'],
        ['relay-2', 'relay-3'],
        ['relay-3', 'core-1'],
      ],
    },
    waves: [
      { wave: 1, threatType: 'malware', count: 5, interval: 1.5 },
      { wave: 2, threatType: 'ddos', count: 8, interval: 1.1 },
    ],
  },
  {
    id: 2,
    name: 'Core Routing Matrix',
    description: 'Protect dual-ingress backbone relays from coordinated packet floods.',
    startingResources: 140,
    coreIntegrity: 100,
    difficultyMultiplier: 1.25,
    topology: {
      nodes: [
        { id: 'entry-1', label: 'Ingress-N', x: 160, y: 210, type: 'entry', maxHealth: 100 },
        { id: 'entry-2', label: 'Ingress-S', x: 160, y: 510, type: 'entry', maxHealth: 100 },
        { id: 'relay-1', label: 'Router-N1', x: 460, y: 210, type: 'relay', maxHealth: 100 },
        { id: 'relay-2', label: 'Router-S1', x: 460, y: 510, type: 'relay', maxHealth: 100 },
        { id: 'relay-3', label: 'Firewall-Hub', x: 760, y: 360, type: 'relay', maxHealth: 130 },
        { id: 'relay-4', label: 'Bridge-E', x: 930, y: 360, type: 'relay', maxHealth: 130 },
        { id: 'core-1', label: 'Core-Vault', x: 1120, y: 360, type: 'core', maxHealth: 175 },
      ],
      links: [
        ['entry-1', 'relay-1'],
        ['entry-2', 'relay-2'],
        ['relay-1', 'relay-2'],
        ['relay-1', 'relay-3'],
        ['relay-2', 'relay-3'],
        ['relay-3', 'relay-4'],
        ['relay-4', 'core-1'],
      ],
    },
    waves: [
      { wave: 1, threatType: 'malware', count: 6, interval: 1.3 },
      { wave: 2, threatType: 'worm', count: 6, interval: 1.2 },
      { wave: 3, threatType: 'ddos', count: 10, interval: 0.9 },
    ],
  },
  {
    id: 3,
    name: 'Sovereign Data Vault',
    description: 'Contain high-severity ransomware and worm swarms targeting the root vault.',
    startingResources: 180,
    coreIntegrity: 100,
    difficultyMultiplier: 1.5,
    topology: {
      nodes: [
        { id: 'entry-1', label: 'Edge-Alpha', x: 150, y: 180, type: 'entry', maxHealth: 100 },
        { id: 'entry-2', label: 'Edge-Beta', x: 150, y: 540, type: 'entry', maxHealth: 100 },
        { id: 'relay-1', label: 'DMZ-North', x: 410, y: 220, type: 'relay', maxHealth: 110 },
        { id: 'relay-2', label: 'DMZ-Center', x: 410, y: 360, type: 'relay', maxHealth: 120 },
        { id: 'relay-3', label: 'DMZ-South', x: 410, y: 500, type: 'relay', maxHealth: 110 },
        { id: 'relay-4', label: 'Cluster-A', x: 740, y: 250, type: 'relay', maxHealth: 130 },
        { id: 'relay-5', label: 'Cluster-B', x: 740, y: 470, type: 'relay', maxHealth: 130 },
        { id: 'core-1', label: 'Root-Vault', x: 1110, y: 360, type: 'core', maxHealth: 200 },
      ],
      links: [
        ['entry-1', 'relay-1'],
        ['entry-1', 'relay-2'],
        ['entry-2', 'relay-2'],
        ['entry-2', 'relay-3'],
        ['relay-1', 'relay-4'],
        ['relay-2', 'relay-4'],
        ['relay-2', 'relay-5'],
        ['relay-3', 'relay-5'],
        ['relay-4', 'core-1'],
        ['relay-5', 'core-1'],
      ],
    },
    waves: [
      { wave: 1, threatType: 'worm', count: 8, interval: 1.1 },
      { wave: 2, threatType: 'ddos', count: 12, interval: 0.8 },
      { wave: 3, threatType: 'ransomware', count: 6, interval: 1.4 },
      { wave: 4, threatType: 'ransomware', count: 8, interval: 1.1 },
    ],
  },
]);

/**
 * Manages progression across the three configured Cyber Defense levels.
 */
export class LevelManager {
  /**
   * @param {object} [options]
   * @param {Array<object>} [options.levels=LEVELS]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   */
  constructor({ levels = LEVELS, eventBus = null } = {}) {
    if (!Array.isArray(levels) || levels.length !== REQUIRED_LEVEL_COUNT) {
      throw new Error(`LevelManager requires exactly ${REQUIRED_LEVEL_COUNT} levels.`);
    }

    this.levels = levels;
    this.eventBus = eventBus;
    this.currentIndex = 0;
  }

  /**
   * Total number of configured levels (always 3).
   * @returns {number}
   */
  getLevelCount() {
    return this.levels.length;
  }

  /**
   * Retrieve the currently active level configuration.
   * @returns {object}
   */
  getCurrentLevel() {
    return this.levels[this.currentIndex];
  }

  /**
   * Retrieve the 1-based current level number.
   * @returns {number}
   */
  getCurrentLevelNumber() {
    return this.currentIndex + 1;
  }

  /**
   * Check if there is another level after the current one.
   * @returns {boolean}
   */
  hasNextLevel() {
    return this.currentIndex < this.levels.length - 1;
  }

  /**
   * Switch to a specific 0-based level index if valid.
   * @param {number} index
   * @returns {object | null}
   */
  loadLevel(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.levels.length) {
      return null;
    }

    this.currentIndex = index;
    const level = this.getCurrentLevel();

    if (this.eventBus) {
      this.eventBus.emit('level:loaded', { index, level });
    }

    return level;
  }

  /**
   * Advance to the next level if available.
   * @returns {object | null}
   */
  nextLevel() {
    if (!this.hasNextLevel()) {
      return null;
    }
    return this.loadLevel(this.currentIndex + 1);
  }

  /**
   * Reset progression back to the first level.
   * @returns {object}
   */
  reset() {
    return this.loadLevel(0);
  }
}
