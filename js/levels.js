export const REQUIRED_LEVEL_COUNT = 3;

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
    startingResources: 120,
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
    name: 'Core Routing Matrix',
    difficultyLabel: 'Normal',
    description: 'Protect dual-ingress backbone relays from coordinated packet floods.',
    startingResources: 140,
    maxResources: 180,
    coreIntegrity: 100,
    difficultyMultiplier: 1.25,
    timeLimitSeconds: 80,
    intro: {
      heading: 'LEVEL 2: CORE ROUTING MATRIX',
      objective: 'Contain Basic and Fast threats across dual ingress points within 01:20 while sentinels patrol the corridors.',
      highlights: [
        'Fast Threats unlocked: High-speed red chevrons require layered firewall interception.',
        'Moving Blockers active: Patrol sentinels deflect threats laterally around lanes.',
        'Containment Timer: Neutralize all 3 waves before 01:20 expires.',
      ],
    },
    threatConfig: {
      availableThreats: ['basic', 'fast'],
      speedMultiplier: 1.1,
      healthMultiplier: 1.1,
      attackMultiplier: 1.1,
      maxActiveThreats: 14,
      initialDelay: 1.4,
      waveDelay: 2.2,
      requireLaunchConfirmation: false,
    },
    blockerConfig: {
      enabled: true,
      blockers: [
        createBlockerConfig({
          id: 'l2-blk-1',
          label: 'Sentinel-W',
          speed: 96,
          radius: 20,
          initialProgress: 0.2,
          waypoints: [
            { x: 310, y: 155 },
            { x: 310, y: 565 },
          ],
          obstructDuration: 0.22,
          redirectSpeed: 120,
          redirectDuration: 0.72,
        }),
        createBlockerConfig({
          id: 'l2-blk-2',
          label: 'Sentinel-E',
          speed: 112,
          radius: 20,
          initialProgress: 0.8,
          waypoints: [
            { x: 605, y: 225 },
            { x: 605, y: 495 },
          ],
          obstructDuration: 0.22,
          redirectSpeed: 130,
          redirectDuration: 0.75,
        }),
      ],
    },
    topology: createLevelTopology({
      nodes: [
        { id: 'l2-entry-1', label: 'Ingress-N', x: 160, y: 210, type: 'entry', shape: 'circle', maxHealth: 100 },
        { id: 'l2-entry-2', label: 'Ingress-S', x: 160, y: 510, type: 'entry', shape: 'circle', maxHealth: 100 },
        { id: 'l2-relay-1', label: 'Router-N1', x: 460, y: 210, type: 'relay', shape: 'hexagon', maxHealth: 110 },
        { id: 'l2-relay-2', label: 'Router-S1', x: 460, y: 510, type: 'relay', shape: 'hexagon', maxHealth: 110 },
        { id: 'l2-relay-3', label: 'Firewall-Hub', x: 750, y: 360, type: 'relay', shape: 'hexagon', maxHealth: 130 },
        { id: 'l2-relay-4', label: 'Bridge-E', x: 935, y: 360, type: 'relay', shape: 'circle', maxHealth: 130 },
        { id: 'l2-core-1', label: 'Core-Vault', x: 1120, y: 360, type: 'core', shape: 'hexagon', maxHealth: 175, baseDefense: 15 },
      ],
      links: [
        ['l2-entry-1', 'l2-relay-1'],
        ['l2-entry-2', 'l2-relay-2'],
        ['l2-relay-1', 'l2-relay-2'],
        ['l2-relay-1', 'l2-relay-3'],
        ['l2-relay-2', 'l2-relay-3'],
        ['l2-relay-3', 'l2-relay-4'],
        ['l2-relay-4', 'l2-core-1'],
      ],
    }),
    waves: [
      { wave: 1, threatType: 'basic', count: 5, interval: 1.5 },
      { wave: 2, threatType: 'fast', count: 6, interval: 1.2, delay: 2.2 },
      { wave: 3, threatTypes: ['basic', 'fast'], count: 8, interval: 1.1, delay: 2.0 },
    ],
  },
  {
    id: 3,
    name: 'Sovereign Data Vault',
    difficultyLabel: 'Hard',
    description: 'Contain high-severity ransomware and worm swarms targeting the root vault.',
    startingResources: 180,
    maxResources: 240,
    coreIntegrity: 100,
    difficultyMultiplier: 1.5,
    timeLimitSeconds: 68,
    intro: {
      heading: 'LEVEL 3: SOVEREIGN DATA VAULT',
      objective: 'Survive all 4 waves including Heavy Attacks within 01:08 with Root-Vault intact.',
      highlights: [
        'Heavy Threats unlocked: Armored octagons inflict severe damage and require upgraded Lv.2–Lv.3 firewalls.',
        'Tighter Timing: 3 fast patrol blockers deflect threats under a 01:08 containment window.',
        'Redistribute units dynamically as frontline relays take pressure.',
      ],
    },
    threatConfig: {
      availableThreats: ['basic', 'fast', 'heavy'],
      speedMultiplier: 1.2,
      healthMultiplier: 1.25,
      attackMultiplier: 1.2,
      maxActiveThreats: 18,
      initialDelay: 1.2,
      waveDelay: 2.0,
      requireLaunchConfirmation: false,
    },
    blockerConfig: {
      enabled: true,
      blockers: [
        createBlockerConfig({
          id: 'l3-blk-1',
          label: 'Gate-Alpha',
          speed: 135,
          radius: 21,
          initialProgress: 0.15,
          waypoints: [
            { x: 280, y: 150 },
            { x: 280, y: 570 },
          ],
          obstructDuration: 0.24,
          redirectSpeed: 145,
          redirectDuration: 0.8,
        }),
        createBlockerConfig({
          id: 'l3-blk-2',
          label: 'Gate-Beta',
          speed: 155,
          radius: 22,
          initialProgress: 0.75,
          waypoints: [
            { x: 560, y: 165 },
            { x: 590, y: 360 },
            { x: 560, y: 555 },
          ],
          obstructDuration: 0.25,
          redirectSpeed: 155,
          redirectDuration: 0.85,
        }),
        createBlockerConfig({
          id: 'l3-blk-3',
          label: 'Aegis-Core',
          speed: 170,
          radius: 23,
          initialProgress: 0.5,
          waypoints: [
            { x: 925, y: 235 },
            { x: 925, y: 485 },
          ],
          obstructDuration: 0.26,
          redirectSpeed: 165,
          redirectDuration: 0.85,
        }),
      ],
    },
    topology: createLevelTopology({
      nodes: [
        { id: 'l3-entry-1', label: 'Edge-Alpha', x: 150, y: 185, type: 'entry', shape: 'circle', maxHealth: 100 },
        { id: 'l3-entry-2', label: 'Edge-Beta', x: 150, y: 535, type: 'entry', shape: 'circle', maxHealth: 100 },
        { id: 'l3-relay-1', label: 'DMZ-North', x: 410, y: 215, type: 'relay', shape: 'hexagon', maxHealth: 120 },
        { id: 'l3-relay-2', label: 'DMZ-Center', x: 410, y: 360, type: 'relay', shape: 'circle', maxHealth: 125 },
        { id: 'l3-relay-3', label: 'DMZ-South', x: 410, y: 505, type: 'relay', shape: 'hexagon', maxHealth: 120 },
        { id: 'l3-relay-4', label: 'Cluster-A', x: 740, y: 250, type: 'relay', shape: 'hexagon', maxHealth: 140 },
        { id: 'l3-relay-5', label: 'Cluster-B', x: 740, y: 470, type: 'relay', shape: 'hexagon', maxHealth: 140 },
        { id: 'l3-core-1', label: 'Root-Vault', x: 1110, y: 360, type: 'core', shape: 'hexagon', maxHealth: 200, baseDefense: 20 },
      ],
      links: [
        ['l3-entry-1', 'l3-relay-1'],
        ['l3-entry-1', 'l3-relay-2'],
        ['l3-entry-2', 'l3-relay-2'],
        ['l3-entry-2', 'l3-relay-3'],
        ['l3-relay-1', 'l3-relay-4'],
        ['l3-relay-2', 'l3-relay-4'],
        ['l3-relay-2', 'l3-relay-5'],
        ['l3-relay-3', 'l3-relay-5'],
        ['l3-relay-4', 'l3-core-1'],
        ['l3-relay-5', 'l3-core-1'],
      ],
    }),
    waves: [
      { wave: 1, threatType: 'basic', count: 6, interval: 1.3 },
      { wave: 2, threatType: 'fast', count: 8, interval: 0.95, delay: 2.0 },
      { wave: 3, threatType: 'heavy', count: 4, interval: 1.8, delay: 2.2 },
      { wave: 4, threatTypes: ['fast', 'heavy', 'basic'], count: 8, interval: 1.2, delay: 2.2 },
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
