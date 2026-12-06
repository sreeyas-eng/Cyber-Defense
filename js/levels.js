export const REQUIRED_LEVEL_COUNT = 3;
export const PROGRESSION_STORAGE_KEY = 'cyber-defense:progression:v1';

/**
 * Reusable factory for configuring an individual network node's position and properties.
 * @param {object} config
 * @param {string} config.id
 * @param {string} [config.label]
 * @param {number} config.x
 * @param {number} config.y
 * @param {string} [config.type='relay'] - 'entry' | 'relay' | 'core'
 * @param {'circle' | 'hexagon'} [config.shape]
 * @param {number} [config.maxHealth=100]
 * @param {number} [config.health]
 * @param {number} [config.radius]
 * @param {string} [config.state]
 * @returns {object}
 */
export function createNodeConfig({
  id,
  label,
  x,
  y,
  type = 'relay',
  shape,
  maxHealth = 100,
  health,
  baseDefense = 0,
  radius,
  critical,
  state,
}) {
  if (!id) {
    throw new Error('createNodeConfig requires a unique node id.');
  }

  return Object.freeze({
    id,
    label: label || id,
    x,
    y,
    type,
    shape: shape || (type === 'entry' ? 'circle' : 'hexagon'),
    maxHealth,
    health: health ?? maxHealth,
    baseDefense,
    radius,
    critical: Boolean(critical ?? type === 'core'),
    state,
  });
}

/**
 * Reusable topology builder validating unique node IDs and valid connection endpoints.
 * @param {object} config
 * @param {Array<object>} config.nodes
 * @param {Array<[string, string]>} config.links
 * @returns {{ nodes: Array<object>, links: Array<[string, string]> }}
 */
export function createLevelTopology({ nodes = [], links = [] }) {
  const normalizedNodes = nodes.map((node) => createNodeConfig(node));
  const ids = new Set();

  for (const node of normalizedNodes) {
    if (ids.has(node.id)) {
      throw new Error(`Duplicate node id "${node.id}" in level topology.`);
    }
    ids.add(node.id);
  }

  for (const [fromId, toId] of links) {
    if (!ids.has(fromId) || !ids.has(toId)) {
      throw new Error(`Invalid topology link ["${fromId}", "${toId}"]: unknown node id.`);
    }
  }

  return Object.freeze({
    nodes: Object.freeze(normalizedNodes),
    links: Object.freeze(links.map((pair) => Object.freeze([...pair]))),
  });
}

/**
 * Reusable factory for configuring a moving blocker obstacle path and behavior per level.
 * @param {object} config
 * @param {string} config.id
 * @param {string} [config.label]
 * @param {Array<{ x: number, y: number } | [number, number]>} config.waypoints
 * @param {number} [config.speed=100]
 * @param {number} [config.radius=20]
 * @param {'pingpong' | 'loop'} [config.mode='pingpong']
 * @param {number} [config.initialProgress=0]
 * @param {boolean} [config.enabled=true]
 * @param {number} [config.obstructDuration=0.24]
 * @param {number} [config.slowFactor=0.25]
 * @param {number} [config.redirectSpeed=125]
 * @param {number} [config.redirectDuration=0.72]
 * @param {number} [config.interactionCooldown=1.25]
 * @returns {object}
 */
export function createBlockerConfig({
  id,
  label,
  waypoints,
  speed = 100,
  radius = 20,
  mode = 'pingpong',
  initialProgress = 0,
  enabled = true,
  obstructDuration = 0.24,
  slowFactor = 0.25,
  redirectSpeed = 125,
  redirectDuration = 0.72,
  interactionCooldown = 1.25,
}) {
  if (!id) {
    throw new Error('createBlockerConfig requires a unique blocker id.');
  }
  if (!Array.isArray(waypoints) || waypoints.length < 2) {
    throw new Error(`Blocker "${id}" requires at least 2 waypoints.`);
  }

  const normalizedWaypoints = waypoints.map((pt) =>
    Object.freeze({
      x: Array.isArray(pt) ? pt[0] : pt.x,
      y: Array.isArray(pt) ? pt[1] : pt.y,
    })
  );

  return Object.freeze({
    id,
    label: label || id,
    waypoints: Object.freeze(normalizedWaypoints),
    speed,
    radius,
    mode,
    initialProgress,
    enabled,
    obstructDuration,
    slowFactor,
    redirectSpeed,
    redirectDuration,
    interactionCooldown,
  });
}

/**
 * Static sector/level definitions for Cyber Defense (exactly 3 levels).
 */
export const LEVELS = Object.freeze([
  {
    id: 1,
    name: 'Network Training',
    difficultyLabel: 'Easy',
    description: 'Single-screen training sector covering node selection, firewall allocation, and Basic Threat defense.',
    startingResources: 125,
    maxResources: 150,
    coreIntegrity: 100,
    difficultyMultiplier: 0.85,
    timeLimitSeconds: null,
    intro: {
      heading: 'LEVEL 1: NETWORK TRAINING',
      objective: 'Allocate firewall units to protect Core-Vault and survive both Basic Threat attack waves.',
      highlights: [
        '1. Node Selection: Click any active node (or press ← / →) to inspect its health and defense.',
        '2. Firewall Allocation: Click "+ Allocate (25)" (or press F / +) to deploy shields with zero time pressure.',
        '3. Defense & Combat: Shields reduce damage and fire interception beams at Basic Threats. Click Launch Wave when ready!',
      ],
    },
    threatConfig: {
      availableThreats: ['basic'],
      speedMultiplier: 0.9,
      healthMultiplier: 1.0,
      attackMultiplier: 1.25,
      maxActiveThreats: 12,
      initialDelay: 0.6,
      waveDelay: 2.5,
      // Level 1 lets beginners allocate and redistribute firewalls with zero time pressure
      requireLaunchConfirmation: true,
    },
    blockerConfig: {
      enabled: false,
      blockers: [],
    },
    topology: createLevelTopology({
      nodes: [
        { id: 'l1-entry-1', label: 'Ingress-A', x: 180, y: 360, type: 'entry', shape: 'circle', maxHealth: 100 },
        { id: 'l1-relay-1', label: 'Relay-N', x: 520, y: 220, type: 'relay', shape: 'hexagon', maxHealth: 100 },
        { id: 'l1-relay-2', label: 'Relay-S', x: 520, y: 500, type: 'relay', shape: 'hexagon', maxHealth: 100 },
        { id: 'l1-relay-3', label: 'Switch-01', x: 840, y: 360, type: 'relay', shape: 'hexagon', maxHealth: 110 },
        { id: 'l1-core-1', label: 'Core-Vault', x: 1100, y: 360, type: 'core', shape: 'hexagon', maxHealth: 100, baseDefense: 5 },
      ],
      links: [
        ['l1-entry-1', 'l1-relay-1'],
        ['l1-entry-1', 'l1-relay-2'],
        ['l1-relay-1', 'l1-relay-3'],
        ['l1-relay-2', 'l1-relay-3'],
        ['l1-relay-3', 'l1-core-1'],
      ],
    }),
    waves: [
      { wave: 1, threatType: 'basic', count: 5, interval: 2.0, entryNodeId: 'l1-entry-1' },
      { wave: 2, threatType: 'basic', count: 7, interval: 1.5, entryNodeId: 'l1-entry-1', delay: 2.5 },
    ],
  },
  {
    id: 2,
    name: 'Advanced Firewall',
    difficultyLabel: 'Medium',
    description: 'Defend an 8-node dual-ingress routing matrix under moderate resource limits, moving blockers, and simultaneous Fast/Heavy assaults.',
    startingResources: 90,
    maxResources: 115,
    coreIntegrity: 100,
    difficultyMultiplier: 1.25,
    timeLimitSeconds: 80,
    intro: {
      heading: 'LEVEL 2: ADVANCED FIREWALL',
      objective: 'Manage moderate firewall resources (90 units) and redistribute shields dynamically to neutralize simultaneous Fast and Heavy attacks before 01:20 expires.',
      highlights: [
        'Expanded Network & Moderate Budget: 8 nodes across dual lanes with 90 starting units — reclaim (- Decrease) and redistribute wisely!',
        'Faster Threats + Simultaneous Waves: Dual-ingress Fast rushes and Heavy breaches hit at once.',
        'Moving Blockers & 01:20 Timer: Patrol sentinels deflect threats laterally around lanes under a containment countdown.',
      ],
    },
    threatConfig: {
      availableThreats: ['basic', 'fast', 'heavy'],
      speedMultiplier: 1.12,
      healthMultiplier: 1.1,
      attackMultiplier: 1.15,
      maxActiveThreats: 16,
      initialDelay: 1.0,
      waveDelay: 2.0,
      requireLaunchConfirmation: false,
    },
    blockerConfig: {
      enabled: true,
      blockers: [
        createBlockerConfig({
          id: 'l2-blk-1',
          label: 'Sentinel-W',
          speed: 104,
          radius: 20,
          initialProgress: 0.2,
          waypoints: [
            { x: 300, y: 145 },
            { x: 300, y: 575 },
          ],
          obstructDuration: 0.22,
          redirectSpeed: 125,
          redirectDuration: 0.72,
        }),
        createBlockerConfig({
          id: 'l2-blk-2',
          label: 'Sentinel-E',
          speed: 118,
          radius: 20,
          initialProgress: 0.8,
          waypoints: [
            { x: 590, y: 175 },
            { x: 590, y: 545 },
          ],
          obstructDuration: 0.22,
          redirectSpeed: 135,
          redirectDuration: 0.75,
        }),
      ],
    },
    topology: createLevelTopology({
      nodes: [
        { id: 'l2-entry-1', label: 'Ingress-N', x: 150, y: 195, type: 'entry', shape: 'circle', maxHealth: 100 },
        { id: 'l2-entry-2', label: 'Ingress-S', x: 150, y: 525, type: 'entry', shape: 'circle', maxHealth: 100 },
        { id: 'l2-relay-1', label: 'Router-N1', x: 450, y: 195, type: 'relay', shape: 'hexagon', maxHealth: 110 },
        { id: 'l2-relay-2', label: 'Router-S1', x: 450, y: 525, type: 'relay', shape: 'hexagon', maxHealth: 110 },
        { id: 'l2-relay-3', label: 'Proxy-N2', x: 730, y: 245, type: 'relay', shape: 'hexagon', maxHealth: 120 },
        { id: 'l2-relay-4', label: 'Proxy-S2', x: 730, y: 475, type: 'relay', shape: 'hexagon', maxHealth: 120 },
        { id: 'l2-relay-5', label: 'Switch-Hub', x: 935, y: 360, type: 'relay', shape: 'circle', maxHealth: 135 },
        { id: 'l2-core-1', label: 'Core-Vault', x: 1125, y: 360, type: 'core', shape: 'hexagon', maxHealth: 130, baseDefense: 10 },
      ],
      links: [
        ['l2-entry-1', 'l2-relay-1'],
        ['l2-entry-2', 'l2-relay-2'],
        ['l2-relay-1', 'l2-relay-2'],
        ['l2-relay-1', 'l2-relay-3'],
        ['l2-relay-1', 'l2-relay-4'],
        ['l2-relay-2', 'l2-relay-4'],
        ['l2-relay-2', 'l2-relay-3'],
        ['l2-relay-3', 'l2-relay-5'],
        ['l2-relay-4', 'l2-relay-5'],
        ['l2-relay-5', 'l2-core-1'],
      ],
    }),
    waves: [
      { wave: 1, threatTypes: ['basic', 'fast'], count: 6, interval: 1.8, simultaneousCount: 1 },
      { wave: 2, threatType: 'fast', count: 8, interval: 2.2, simultaneousCount: 2, delay: 2.0 },
      { wave: 3, threatTypes: ['heavy', 'fast'], count: 8, interval: 3.0, simultaneousCount: 2, delay: 2.2 },
    ],
  },
  {
    id: 3,
    name: 'Cyber Warfare',
    difficultyLabel: 'Hardest',
    description: 'Final campaign assault across an 11-node backbone under tight resource limits, 3 moving blockers, all threat types, and a tight 01:05 timer.',
    startingResources: 75,
    maxResources: 140,
    coreIntegrity: 100,
    difficultyMultiplier: 1.6,
    timeLimitSeconds: 65,
    intro: {
      heading: 'LEVEL 3: CYBER WARFARE',
      objective: 'Survive all 4 waves including the Final Assault Wave within 01:05 while keeping critical nodes (Cluster-A, Cluster-B, Root-Vault) operational.',
      highlights: [
        '11-Node Critical Backbone: Losing Cluster-A or Cluster-B shocks Core Integrity (-30%); protect all critical nodes!',
        'Limited Starting Budget (75 units): Earn units from interceptions and redistribute/upgrade to Lv.2–Lv.3 before Wave 4.',
        'Hardest Escalation: All 3 threat types in triple-ingress simultaneous waves + 3 fast blockers under a 01:05 timer.',
      ],
    },
    threatConfig: {
      availableThreats: ['basic', 'fast', 'heavy'],
      speedMultiplier: 1.2,
      healthMultiplier: 1.2,
      attackMultiplier: 1.25,
      maxActiveThreats: 22,
      initialDelay: 0.9,
      waveDelay: 1.8,
      requireLaunchConfirmation: false,
    },
    blockerConfig: {
      enabled: true,
      blockers: [
        createBlockerConfig({
          id: 'l3-blk-1',
          label: 'Gate-Alpha',
          speed: 145,
          radius: 21,
          initialProgress: 0.1,
          waypoints: [
            { x: 268, y: 135 },
            { x: 268, y: 585 },
          ],
          obstructDuration: 0.24,
          redirectSpeed: 150,
          redirectDuration: 0.8,
        }),
        createBlockerConfig({
          id: 'l3-blk-2',
          label: 'Gate-Beta',
          speed: 165,
          radius: 22,
          initialProgress: 0.75,
          waypoints: [
            { x: 530, y: 155 },
            { x: 565, y: 360 },
            { x: 530, y: 565 },
          ],
          obstructDuration: 0.25,
          redirectSpeed: 160,
          redirectDuration: 0.85,
        }),
        createBlockerConfig({
          id: 'l3-blk-3',
          label: 'Aegis-Core',
          speed: 185,
          radius: 22,
          initialProgress: 0.45,
          waypoints: [
            { x: 800, y: 195 },
            { x: 800, y: 525 },
          ],
          obstructDuration: 0.26,
          redirectSpeed: 170,
          redirectDuration: 0.85,
        }),
      ],
    },
    topology: createLevelTopology({
      nodes: [
        { id: 'l3-entry-1', label: 'Edge-North', x: 135, y: 165, type: 'entry', shape: 'circle', maxHealth: 100 },
        { id: 'l3-entry-2', label: 'Edge-Center', x: 135, y: 360, type: 'entry', shape: 'circle', maxHealth: 100 },
        { id: 'l3-entry-3', label: 'Edge-South', x: 135, y: 555, type: 'entry', shape: 'circle', maxHealth: 100 },
        { id: 'l3-relay-1', label: 'DMZ-North', x: 400, y: 175, type: 'relay', shape: 'hexagon', maxHealth: 115 },
        { id: 'l3-relay-2', label: 'DMZ-Center', x: 400, y: 360, type: 'relay', shape: 'hexagon', maxHealth: 120 },
        { id: 'l3-relay-3', label: 'DMZ-South', x: 400, y: 545, type: 'relay', shape: 'hexagon', maxHealth: 115 },
        { id: 'l3-relay-4', label: 'Cluster-A', x: 685, y: 225, type: 'relay', shape: 'hexagon', maxHealth: 130, baseDefense: 5, critical: true },
        { id: 'l3-relay-5', label: 'Spine-Hub', x: 685, y: 360, type: 'relay', shape: 'circle', maxHealth: 125 },
        { id: 'l3-relay-6', label: 'Cluster-B', x: 685, y: 495, type: 'relay', shape: 'hexagon', maxHealth: 130, baseDefense: 5, critical: true },
        { id: 'l3-relay-7', label: 'Bastion-X', x: 915, y: 360, type: 'relay', shape: 'circle', maxHealth: 145 },
        { id: 'l3-core-1', label: 'Root-Vault', x: 1135, y: 360, type: 'core', shape: 'hexagon', maxHealth: 160, baseDefense: 15, critical: true },
      ],
      links: [
        ['l3-entry-1', 'l3-relay-1'],
        ['l3-entry-1', 'l3-relay-2'],
        ['l3-entry-2', 'l3-relay-1'],
        ['l3-entry-2', 'l3-relay-2'],
        ['l3-entry-2', 'l3-relay-3'],
        ['l3-entry-3', 'l3-relay-2'],
        ['l3-entry-3', 'l3-relay-3'],
        ['l3-relay-1', 'l3-relay-4'],
        ['l3-relay-1', 'l3-relay-5'],
        ['l3-relay-2', 'l3-relay-4'],
        ['l3-relay-2', 'l3-relay-5'],
        ['l3-relay-2', 'l3-relay-6'],
        ['l3-relay-3', 'l3-relay-5'],
        ['l3-relay-3', 'l3-relay-6'],
        ['l3-relay-4', 'l3-relay-7'],
        ['l3-relay-5', 'l3-relay-7'],
        ['l3-relay-6', 'l3-relay-7'],
        ['l3-relay-7', 'l3-core-1'],
      ],
    }),
    waves: [
      { wave: 1, threatTypes: ['basic', 'fast'], count: 6, interval: 2.0, simultaneousCount: 2 },
      { wave: 2, threatTypes: ['fast', 'basic', 'fast'], count: 9, interval: 2.3, simultaneousCount: 3, delay: 2.0 },
      { wave: 3, threatTypes: ['heavy', 'fast'], count: 6, interval: 3.4, simultaneousCount: 2, delay: 2.2 },
      { wave: 4, isFinalWave: true, threatTypes: ['heavy', 'fast', 'basic'], count: 9, interval: 3.1, simultaneousCount: 3, delay: 2.4 },
    ],
  },
]);

/**
 * Manages progression, unlocks, completion tracking, and localStorage persistence
 * across the three configured Cyber Defense levels.
 */
export class LevelManager {
  /**
   * @param {object} [options]
   * @param {Array<object>} [options.levels=LEVELS]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   * @param {string} [options.storageKey=PROGRESSION_STORAGE_KEY]
   * @param {Storage | null} [options.storage]
   */
  constructor({
    levels = LEVELS,
    eventBus = null,
    storageKey = PROGRESSION_STORAGE_KEY,
    storage = typeof window !== 'undefined' ? window.localStorage : null,
  } = {}) {
    if (!Array.isArray(levels) || levels.length !== REQUIRED_LEVEL_COUNT) {
      throw new Error(`LevelManager requires exactly ${REQUIRED_LEVEL_COUNT} levels.`);
    }

    this.levels = levels;
    this.eventBus = eventBus;
    this.storageKey = storageKey;
    this.storage = storage;
    this.currentIndex = 0;

    this.unlockedMaxLevel = 1;
    /** @type {Set<number>} */
    this.completedLevels = new Set();
    /** @type {Map<number, number>} */
    this.bestScores = new Map();
    this.campaignCompletions = 0;
    this.bestCampaignScore = 0;
    /** @type {number | null} */
    this.bestCompletionSeconds = null;
    /** @type {string | null} */
    this.bestRank = null;

    this.loadProgression();
  }

  /**
   * Load unlocked and completed level progression safely from localStorage.
   */
  loadProgression() {
    this.unlockedMaxLevel = 1;
    this.completedLevels.clear();
    this.bestScores.clear();
    this.campaignCompletions = 0;
    this.bestCampaignScore = 0;
    this.bestCompletionSeconds = null;
    this.bestRank = null;

    if (!this.storage) return;

    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return;

      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return;

      if (Array.isArray(parsed.completedLevels)) {
        for (const id of parsed.completedLevels) {
          if (Number.isInteger(id) && id >= 1 && id <= this.levels.length) {
            this.completedLevels.add(id);
          }
        }
      }

      let unlocked = 1;
      if (this.completedLevels.has(1)) {
        unlocked = 2;
      }
      if (this.completedLevels.has(1) && this.completedLevels.has(2)) {
        unlocked = 3;
      }
      if (
        Number.isInteger(parsed.unlockedMaxLevel) &&
        parsed.unlockedMaxLevel >= 1 &&
        parsed.unlockedMaxLevel <= this.levels.length
      ) {
        unlocked = Math.max(1, Math.min(unlocked, parsed.unlockedMaxLevel));
      }
      // Always guarantee completed Level 1 unlocks Level 2 and completed Level 2 unlocks Level 3
      if (this.completedLevels.has(1)) unlocked = Math.max(unlocked, 2);
      if (this.completedLevels.has(2) && this.completedLevels.has(1)) {
        unlocked = Math.max(unlocked, 3);
      }
      this.unlockedMaxLevel = unlocked;

      if (parsed.bestScores && typeof parsed.bestScores === 'object') {
        for (const [key, value] of Object.entries(parsed.bestScores)) {
          const levelId = Number(key);
          if (
            Number.isInteger(levelId) &&
            levelId >= 1 &&
            levelId <= this.levels.length &&
            Number.isFinite(value) &&
            value >= 0
          ) {
            this.bestScores.set(levelId, Math.round(value));
          }
        }
      }

      if (Number.isInteger(parsed.campaignCompletions) && parsed.campaignCompletions >= 0) {
        this.campaignCompletions = parsed.campaignCompletions;
      }
      if (Number.isFinite(parsed.bestCampaignScore) && parsed.bestCampaignScore >= 0) {
        this.bestCampaignScore = Math.round(parsed.bestCampaignScore);
      }
      if (Number.isFinite(parsed.bestCompletionSeconds) && parsed.bestCompletionSeconds > 0) {
        this.bestCompletionSeconds = Math.round(parsed.bestCompletionSeconds);
      }
      if (typeof parsed.bestRank === 'string' && ['S', 'A', 'B', 'C'].includes(parsed.bestRank)) {
        this.bestRank = parsed.bestRank;
      }
    } catch {
      // Ignore malformed storage data and fall back cleanly to Level 1 unlocked only.
      this.unlockedMaxLevel = 1;
      this.completedLevels.clear();
      this.bestScores.clear();
      this.campaignCompletions = 0;
      this.bestCampaignScore = 0;
      this.bestCompletionSeconds = null;
      this.bestRank = null;
    }
  }

  /**
   * Persist current unlocked & completed level progression to localStorage.
   */
  saveProgression() {
    if (!this.storage) return;

    try {
      const payload = {
        unlockedMaxLevel: this.unlockedMaxLevel,
        completedLevels: [...this.completedLevels].sort((a, b) => a - b),
        bestScores: Object.fromEntries(this.bestScores.entries()),
        campaignCompletions: this.campaignCompletions,
        bestCampaignScore: this.bestCampaignScore,
        bestCompletionSeconds: this.bestCompletionSeconds,
        bestRank: this.bestRank,
      };
      this.storage.setItem(this.storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage quota / private browsing write errors gracefully.
    }
  }

  /**
   * Check whether a 1-based level number is unlocked for play.
   * @param {number} levelNumber
   * @returns {boolean}
   */
  isLevelUnlocked(levelNumber) {
    return (
      Number.isInteger(levelNumber) &&
      levelNumber >= 1 &&
      levelNumber <= this.levels.length &&
      levelNumber <= this.unlockedMaxLevel
    );
  }

  /**
   * Check whether a 0-based level index is unlocked.
   * @param {number} index
   * @returns {boolean}
   */
  isLevelUnlockedByIndex(index) {
    return Number.isInteger(index) && index >= 0 && index < this.levels.length && this.isLevelUnlocked(index + 1);
  }

  /**
   * Check whether a 1-based level number has been completed.
   * @param {number} levelNumber
   * @returns {boolean}
   */
  isLevelCompleted(levelNumber) {
    return this.completedLevels.has(levelNumber);
  }

  /**
   * Highest unlocked level number (1..3).
   * @returns {number}
   */
  getUnlockedMaxLevel() {
    return this.unlockedMaxLevel;
  }

  /**
   * Retrieve the best recorded score for a given 1-based level number.
   * @param {number} levelNumber
   * @returns {number}
   */
  getBestScore(levelNumber) {
    return this.bestScores.get(levelNumber) ?? 0;
  }

  /**
   * Sum of best recorded individual scores across all configured levels.
   * @returns {number}
   */
  getTotalBestScore() {
    let total = 0;
    for (const val of this.bestScores.values()) {
      total += val;
    }
    return total;
  }

  /**
   * Record full 3-level campaign victory achievements without overwriting lower records.
   * @param {object} params
   * @param {number} [params.totalScore=0]
   * @param {number} [params.completionSeconds=0]
   * @param {string} [params.rank='C']
   */
  recordCampaignVictory({ totalScore = 0, completionSeconds = 0, rank = 'C' } = {}) {
    this.campaignCompletions += 1;

    const cleanScore = Math.max(0, Math.round(Number.isFinite(totalScore) ? totalScore : 0));
    if (cleanScore > this.bestCampaignScore) {
      this.bestCampaignScore = cleanScore;
    }

    const cleanSeconds = Math.max(1, Math.round(Number.isFinite(completionSeconds) ? completionSeconds : 0));
    if (this.bestCompletionSeconds === null || cleanSeconds < this.bestCompletionSeconds) {
      this.bestCompletionSeconds = cleanSeconds;
    }

    const rankOrder = { S: 4, A: 3, B: 2, C: 1 };
    if (!this.bestRank || (rankOrder[rank] ?? 0) > (rankOrder[this.bestRank] ?? 0)) {
      this.bestRank = rank;
    }

    this.saveProgression();

    if (this.eventBus) {
      this.eventBus.emit('progression:updated', {
        unlockedMaxLevel: this.unlockedMaxLevel,
        completedLevels: [...this.completedLevels],
        campaignCompletions: this.campaignCompletions,
        bestCampaignScore: this.bestCampaignScore,
        bestRank: this.bestRank,
      });
    }
  }

  /**
   * Return structured UI cards data for all configured levels.
   * @returns {Array<{
   *   index: number,
   *   id: number,
   *   name: string,
   *   difficulty: string,
   *   description: string,
   *   unlocked: boolean,
   *   completed: boolean,
   *   bestScore: number,
   *   timeLimitSeconds: number | null
   * }>}
   */
  getProgressionSummaries() {
    return this.levels.map((level, index) => ({
      index,
      id: level.id,
      name: level.name,
      difficulty: level.difficultyLabel || 'Normal',
      description: level.description,
      unlocked: this.isLevelUnlocked(level.id),
      completed: this.isLevelCompleted(level.id),
      bestScore: this.getBestScore(level.id),
      timeLimitSeconds: level.timeLimitSeconds ?? null,
    }));
  }

  /**
   * Mark a level completed, unlock the sequential next level, update best score, and save.
   * @param {number} levelNumber
   * @param {number} [levelScore=0]
   */
  markLevelCompleted(levelNumber, levelScore = 0) {
    if (!Number.isInteger(levelNumber) || levelNumber < 1 || levelNumber > this.levels.length) {
      return;
    }

    this.completedLevels.add(levelNumber);

    if (levelNumber === 1) {
      this.unlockedMaxLevel = Math.max(this.unlockedMaxLevel, 2);
    } else if (levelNumber === 2 && this.completedLevels.has(1)) {
      this.unlockedMaxLevel = Math.max(this.unlockedMaxLevel, 3);
    }

    const cleanScore = Math.max(0, Math.round(Number.isFinite(levelScore) ? levelScore : 0));
    const prevBest = this.bestScores.get(levelNumber) ?? 0;
    if (cleanScore > prevBest) {
      this.bestScores.set(levelNumber, cleanScore);
    }

    this.saveProgression();

    if (this.eventBus) {
      this.eventBus.emit('progression:updated', {
        unlockedMaxLevel: this.unlockedMaxLevel,
        completedLevels: [...this.completedLevels],
      });
    }
  }

  /**
   * Clear saved progression and lock all levels beyond Level 1.
   */
  resetProgression() {
    this.unlockedMaxLevel = 1;
    this.completedLevels.clear();
    this.bestScores.clear();
    this.campaignCompletions = 0;
    this.bestCampaignScore = 0;
    this.bestCompletionSeconds = null;
    this.bestRank = null;
    this.currentIndex = 0;

    if (this.storage) {
      try {
        this.storage.removeItem(this.storageKey);
      } catch {
        // Ignore storage errors gracefully.
      }
    }

    if (this.eventBus) {
      this.eventBus.emit('progression:updated', {
        unlockedMaxLevel: 1,
        completedLevels: [],
      });
    }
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
   * Switch to a specific 0-based level index if valid and unlocked.
   * Prevents skipping locked levels.
   * @param {number} index
   * @param {object} [options]
   * @param {boolean} [options.ignoreLock=false]
   * @returns {object | null}
   */
  loadLevel(index, { ignoreLock = false } = {}) {
    if (!Number.isInteger(index) || index < 0 || index >= this.levels.length) {
      return null;
    }

    if (!ignoreLock && !this.isLevelUnlockedByIndex(index)) {
      if (this.eventBus) {
        this.eventBus.emit('level:locked', {
          index,
          level: this.levels[index],
          unlockedMaxLevel: this.unlockedMaxLevel,
        });
      }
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
