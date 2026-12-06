import { COLORS, clamp, createId, entitiesCollide } from './utils.js';
import { drawGlowEffect, drawNodeHealthBar, drawPolygonPath } from './renderer.js';

export const THREAT_TYPES = Object.freeze({
  BASIC: 'basic',
  FAST: 'fast',
  HEAVY: 'heavy',
  // Legacy aliases mapped onto the three core threat categories
  MALWARE: 'basic',
  DDOS: 'fast',
  WORM: 'fast',
  RANSOMWARE: 'heavy',
});

/**
 * Normalize legacy or category threat names into canonical threat types.
 * @param {string} type
 * @returns {'basic' | 'fast' | 'heavy'}
 */
export function normalizeThreatType(type) {
  if (type === 'fast' || type === 'ddos' || type === 'worm') {
    return THREAT_TYPES.FAST;
  }
  if (type === 'heavy' || type === 'ransomware') {
    return THREAT_TYPES.HEAVY;
  }
  return THREAT_TYPES.BASIC;
}

/**
 * Threat category definitions with independent speed, health, damage, and visual traits.
 */
export const THREAT_PRESETS = Object.freeze({
  [THREAT_TYPES.BASIC]: Object.freeze({
    category: 'BASIC ATTACK',
    speed: 65,
    maxHealth: 40,
    attackStrength: 8,
    reward: 15,
    radius: 8,
    shape: 'diamond',
    color: '#ff7a1a',
    coreColor: '#fed7aa',
  }),
  [THREAT_TYPES.FAST]: Object.freeze({
    category: 'FAST ATTACK',
    speed: 112,
    maxHealth: 24,
    attackStrength: 14,
    reward: 20,
    radius: 7,
    shape: 'chevron',
    color: '#ff2e4c',
    coreColor: '#fecdd3',
  }),
  [THREAT_TYPES.HEAVY]: Object.freeze({
    category: 'HEAVY ATTACK',
    speed: 40,
    maxHealth: 115,
    attackStrength: 28,
    reward: 40,
    radius: 11,
    shape: 'octagon',
    color: '#dc2626',
    coreColor: '#fca5a5',
  }),
});

const DEFAULT_MAX_ACTIVE_THREATS = 20;
const MIN_SPAWN_INTERVAL = 0.4;
const MAX_POOL_SIZE = 32;
const MAX_DESTRUCTION_EFFECTS = 24;

/**
 * Reusable data structure representing an incoming cyber threat packet.
 */
export class CyberThreat {
  /**
   * @param {object} [config]
   */
  constructor(config = {}) {
    this.id = config.id || createId('threat');
    this.reset(config);
  }

  /**
   * Initialize or re-initialize this threat instance for reuse.
   * @param {object} [config]
   * @param {boolean} [forceNewId=false]
   */
  reset(config = {}, forceNewId = false) {
    const type = normalizeThreatType(config.type);
    const preset = THREAT_PRESETS[type] || THREAT_PRESETS[THREAT_TYPES.BASIC];

    if (config.id) {
      this.id = config.id;
    } else if (!this.id || forceNewId || config.assignNewId) {
      this.id = createId('threat');
    }

    this.type = type;
    this.category = config.category ?? preset.category;
    this.x = config.x ?? 0;
    this.y = config.y ?? 0;
    this.speed = Math.max(10, config.speed ?? preset.speed);
    this.maxHealth = Math.max(1, config.maxHealth ?? preset.maxHealth);
    this.health = this.maxHealth;
    this.attackStrength = Math.max(1, config.attackStrength ?? config.damage ?? preset.attackStrength);
    this.damage = this.attackStrength;
    this.reward = config.reward ?? preset.reward;
    this.radius = config.radius ?? preset.radius;
    this.shape = config.shape ?? preset.shape;
    this.color = config.color ?? preset.color ?? COLORS.danger;
    this.coreColor = config.coreColor ?? preset.coreColor ?? '#fecdd3';

    this.path = Array.isArray(config.path) ? [...config.path] : [];
    this.pathIndex = config.pathIndex ?? (this.path.length > 1 ? 1 : 0);
    this.spawnNodeId = config.spawnNodeId ?? this.path[0] ?? null;
    this.angle = 0;

    this.allowRepeatedDamage = Boolean(config.allowRepeatedDamage ?? false);
    this.repeatDamageCooldown = Math.max(0.2, config.repeatDamageCooldown ?? 1.0);
    this.consumeOnImpact = Boolean(config.consumeOnImpact ?? false);

    this.active = true;
    this.neutralized = false;
    this.reachedCore = false;
    this.coreDamageApplied = false;
    this.obstructionTimer = 0;
    this.obstructionSlowFactor = 1;
    this.redirectTimer = 0;
    this.redirectDuration = 0;
    this.redirectVx = 0;
    this.redirectVy = 0;
    this.redirectFlashTimer = 0;
    this.safeBounds = null;
    if (this.damagedNodes) {
      this.damagedNodes.clear();
    } else {
      /** @type {Set<string>} */
      this.damagedNodes = new Set();
    }
    if (this.nodeHitTimers) {
      this.nodeHitTimers.clear();
    } else {
      /** @type {Map<string, number>} */
      this.nodeHitTimers = new Map();
    }
  }

  /**
   * Temporarily obstruct and laterally redirect this threat after colliding with a moving blocker.
   * Ensures clean separation without trapping or invalidating the threat path.
   * @param {{
   *   pushX?: number,
   *   pushY?: number,
   *   redirectVx?: number,
   *   redirectVy?: number,
   *   obstructDuration?: number,
   *   redirectDuration?: number,
   *   slowFactor?: number
   * }} redirection
   * @param {{ minX: number, maxX: number, minY: number, maxY: number } | null} [safeBounds=null]
   */
  applyObstruction(redirection = {}, safeBounds = null) {
    if (!this.isAlive()) return;

    if (Number.isFinite(redirection.pushX)) {
      this.x = redirection.pushX;
    }
    if (Number.isFinite(redirection.pushY)) {
      this.y = redirection.pushY;
    }
    if (safeBounds) {
      this.safeBounds = safeBounds;
    }

    this.obstructionTimer = Math.max(
      this.obstructionTimer,
      redirection.obstructDuration ?? 0.24
    );
    this.obstructionSlowFactor = redirection.slowFactor ?? 0.25;
    this.redirectVx = redirection.redirectVx ?? 0;
    this.redirectVy = redirection.redirectVy ?? 0;
    this.redirectDuration = Math.max(0.05, redirection.redirectDuration ?? 0.72);
    this.redirectTimer = this.redirectDuration;
    this.redirectFlashTimer = 0.48;
  }

  /**
   * Check whether this threat has already applied attack damage to a given node.
   * Prevents duplicate damage events.
   * @param {string} nodeId
   * @returns {boolean}
   */
  hasDamagedNode(nodeId) {
    return this.damagedNodes.has(nodeId);
  }

  /**
   * Determine if this threat is permitted to damage the specified node right now.
   * Blocks repeated hits unless allowRepeatedDamage is explicitly enabled and cooled down.
   * @param {string} nodeId
   * @returns {boolean}
   */
  canDamageNode(nodeId) {
    if (!nodeId || !this.isAlive()) return false;
    if (!this.allowRepeatedDamage) {
      return !this.damagedNodes.has(nodeId);
    }
    return (this.nodeHitTimers.get(nodeId) ?? 0) <= 0;
  }

  /**
   * Record that this threat has applied damage to a given node.
   * @param {string} nodeId
   */
  markNodeDamaged(nodeId) {
    if (!nodeId) return;
    this.damagedNodes.add(nodeId);
    if (this.allowRepeatedDamage) {
      this.nodeHitTimers.set(nodeId, this.repeatDamageCooldown);
    }
  }

  /**
   * Deactivate this threat cleanly after attack resolution.
   * @param {'resolved' | 'core' | 'neutralized'} [reason='resolved']
   */
  deactivate(reason = 'resolved') {
    this.active = false;
    if (reason === 'core') {
      this.reachedCore = true;
    } else if (reason === 'neutralized') {
      this.neutralized = true;
    }
  }

  /**
   * Assign a route of node identifiers for the threat to traverse.
   * @param {string[]} nodeIds
   * @param {number} [startIndex=0]
   */
  setPath(nodeIds, startIndex = 0) {
    this.path = Array.isArray(nodeIds) ? [...nodeIds] : [];
    this.pathIndex = startIndex;
  }

  /**
   * Retrieve the next target node identifier along the path.
   * @returns {string | null}
   */
  getNextTargetId() {
    return this.path[this.pathIndex] ?? null;
  }

  /**
   * Advance to the next waypoint along the path.
   * @returns {string | null}
   */
  advanceWaypoint() {
    this.pathIndex += 1;
    return this.getNextTargetId();
  }

  /**
   * Move smoothly toward the next node along the threat's path using delta time.
   * @param {number} dt
   * @param {import('./network.js').Network} network
   * @param {(threat: CyberThreat, node: import('./network.js').NetworkNode) => void} [onReachNode]
   */
  updateMovement(dt, network, onReachNode) {
    if (!this.isAlive() || !network || dt <= 0) return;

    if (this.redirectFlashTimer > 0) {
      this.redirectFlashTimer = Math.max(0, this.redirectFlashTimer - dt);
    }

    let moveSpeedFactor = 1;
    if (this.obstructionTimer > 0) {
      this.obstructionTimer = Math.max(0, this.obstructionTimer - dt);
      moveSpeedFactor = this.obstructionSlowFactor;
    }

    if (this.redirectTimer > 0 && this.redirectDuration > 0) {
      const weight = this.redirectTimer / this.redirectDuration;
      this.x += this.redirectVx * weight * dt;
      this.y += this.redirectVy * weight * dt;
      if (this.safeBounds) {
        this.x = clamp(this.x, this.safeBounds.minX, this.safeBounds.maxX);
        this.y = clamp(this.y, this.safeBounds.minY, this.safeBounds.maxY);
      }
      this.redirectTimer = Math.max(0, this.redirectTimer - dt);
    }

    if (this.allowRepeatedDamage && this.nodeHitTimers.size > 0) {
      for (const [nodeId, remaining] of this.nodeHitTimers.entries()) {
        const nextRemaining = Math.max(0, remaining - dt);
        if (nextRemaining === 0) {
          this.nodeHitTimers.delete(nodeId);
        } else {
          this.nodeHitTimers.set(nodeId, nextRemaining);
        }
      }
    }

    let remainingDistance = this.speed * moveSpeedFactor * dt;

    while (remainingDistance > 0 && this.isAlive()) {
      const targetId = this.getNextTargetId();
      if (!targetId) {
        this.active = false;
        break;
      }

      const targetNode = network.getNodeById(targetId);
      if (!targetNode) {
        this.active = false;
        break;
      }

      const dx = targetNode.x - this.x;
      const dy = targetNode.y - this.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.001) {
        this.angle = Math.atan2(dy, dx);
      }

      if (dist <= remainingDistance) {
        this.x = targetNode.x;
        this.y = targetNode.y;
        remainingDistance -= dist;

        if (typeof onReachNode === 'function') {
          onReachNode(this, targetNode);
        }

        if (!this.isAlive()) {
          break;
        }

        const nextTargetId = this.advanceWaypoint();
        if (!nextTargetId) {
          this.reachedCore = true;
          this.active = false;
          break;
        }
      } else {
        this.x += (dx / dist) * remainingDistance;
        this.y += (dy / dist) * remainingDistance;
        remainingDistance = 0;
      }
    }
  }

  /**
   * Apply firewall damage to this threat.
   * @param {number} amount
   * @returns {boolean} True if this hit neutralized the threat.
   */
  takeDamage(amount) {
    if (!this.isAlive()) return false;

    this.health = Math.max(0, this.health - Math.max(0, amount));
    if (this.health === 0) {
      this.neutralized = true;
      this.active = false;
      return true;
    }
    return false;
  }

  /**
   * Check whether the threat is active and not yet neutralized.
   * @returns {boolean}
   */
  isAlive() {
    return this.active && !this.neutralized && !this.reachedCore && this.health > 0;
  }
}

export { CyberThreat as CyberAttack };

/**
 * Manages cyberattack wave scheduling, entry-point spawning, delta-time movement,
 * reusable threat pooling, and cleanup of inactive threats.
 */
export class EnemyManager {
  /**
   * @param {object} [options]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   */
  constructor({ eventBus = null } = {}) {
    /** @type {CyberThreat[]} */
    this.enemies = [];
    /** @type {CyberThreat[]} */
    this._pool = [];
    /** @type {Array<{ x: number, y: number, radius: number, color: string, reward: number, timer: number, duration: number }>} */
    this.destructionEffects = [];
    /** @type {Array<{ x: number, y: number, radius: number, color: string, reward: number, timer: number, duration: number }>} */
    this._effectPool = [];
    this._threatBarOptions = { width: 24, height: 3, fillColor: COLORS.danger };
    this._objectiveCache = {
      currentWave: 0,
      totalWaves: 0,
      clearedThreats: 0,
      totalThreats: 0,
      remainingThreats: 0,
      awaitingLaunch: false,
    };
    this.eventBus = eventBus;

    this.waves = [];
    this.allowedThreatTypes = new Set(Object.values(THREAT_TYPES));
    this.waveIndex = 0;
    this.waveSpawned = 0;
    this.spawnTimer = 0;
    this.waveDelayTimer = 0;
    this.spawnCounter = 0;
    this.awaitingLaunch = false;
    this.spawningStopped = false;
    this._finalWaveEmitted = false;

    this.levelConfig = {
      speedMultiplier: 1,
      healthMultiplier: 1,
      attackMultiplier: 1,
      maxActiveThreats: DEFAULT_MAX_ACTIVE_THREATS,
      waveDelay: 2.0,
    };
  }

  /**
   * Clear active threats and reset wave timers (retaining reusable threat & effect pools).
   */
  reset() {
    for (let i = 0; i < this.enemies.length; i += 1) {
      this.releaseToPool(this.enemies[i]);
    }
    this.enemies.length = 0;
    for (let i = 0; i < this.destructionEffects.length; i += 1) {
      if (this._effectPool.length < MAX_DESTRUCTION_EFFECTS) {
        this._effectPool.push(this.destructionEffects[i]);
      }
    }
    this.destructionEffects.length = 0;
    this.waves = [];
    this.allowedThreatTypes = new Set(Object.values(THREAT_TYPES));
    this.waveIndex = 0;
    this.waveSpawned = 0;
    this.spawnTimer = 0;
    this.waveDelayTimer = 0;
    this.spawnCounter = 0;
    this.awaitingLaunch = false;
    this.spawningStopped = false;
    this._finalWaveEmitted = false;
  }

  /**
   * Configure wave schedule and threat multipliers for the active level.
   * @param {Array<object>} [waves=[]]
   * @param {object} [threatConfig={}]
   */
  loadWaves(waves = [], threatConfig = {}) {
    this.reset();
    this.waves = Array.isArray(waves) ? waves.map((wave) => ({ ...wave })) : [];
    const available = Array.isArray(threatConfig.availableThreats) && threatConfig.availableThreats.length > 0
      ? threatConfig.availableThreats.map((t) => normalizeThreatType(t))
      : Object.values(THREAT_TYPES);
    this.allowedThreatTypes = new Set(available);
    this.levelConfig = {
      speedMultiplier: threatConfig.speedMultiplier ?? 1,
      healthMultiplier: threatConfig.healthMultiplier ?? 1,
      attackMultiplier: threatConfig.attackMultiplier ?? 1,
      maxActiveThreats: Math.max(1, threatConfig.maxActiveThreats ?? DEFAULT_MAX_ACTIVE_THREATS),
      waveDelay: Math.max(0.5, threatConfig.waveDelay ?? 2.0),
      requireLaunchConfirmation: Boolean(threatConfig.requireLaunchConfirmation),
    };
    this.awaitingLaunch = this.levelConfig.requireLaunchConfirmation && this.waves.length > 0;
    this.spawnTimer = threatConfig.initialDelay ?? 0.6;
  }

  /**
   * Check whether the current level is in a calm preparation phase awaiting wave launch.
   * @returns {boolean}
   */
  isAwaitingLaunch() {
    return this.awaitingLaunch;
  }

  /**
   * Start spawning configured threat waves after preparation.
   * @returns {boolean}
   */
  launchWaves() {
    if (!this.awaitingLaunch) {
      return false;
    }
    this.awaitingLaunch = false;
    this.spawningStopped = false;
    this.spawnTimer = 0.2;
    return true;
  }

  /**
   * Halt wave spawning immediately upon level completion, victory, or game over.
   */
  stopSpawning() {
    this.spawningStopped = true;
    this.awaitingLaunch = false;
  }

  /**
   * Store an inactive threat object in the internal pool for reuse.
   * @param {CyberThreat} threat
   */
  releaseToPool(threat) {
    if (threat && this._pool.length < MAX_POOL_SIZE) {
      threat.active = false;
      this._pool.push(threat);
    }
  }

  /**
   * Acquire a reusable CyberThreat instance from the pool or allocate a new one.
   * @param {object} config
   * @returns {CyberThreat}
   */
  acquireThreat(config) {
    if (this._pool.length > 0) {
      const reused = this._pool.pop();
      reused.reset(config, true);
      return reused;
    }
    return new CyberThreat(config);
  }

  /**
   * Create and register a new cyber threat entity (respecting active threat cap).
   * @param {object} config
   * @returns {CyberThreat | null}
   */
  spawn(config = {}) {
    if (this.enemies.length >= this.levelConfig.maxActiveThreats) {
      return null;
    }

    const threat = this.acquireThreat(config);
    this.enemies.push(threat);

    if (this.eventBus) {
      this.eventBus.emit('threat:spawned', { threat });
    }

    return threat;
  }

  /**
   * Spawn the next threat from a wave definition at a designated network entry node.
   * @param {object} wave
   * @param {import('./network.js').Network} network
   * @returns {CyberThreat | null}
   */
  spawnFromWave(wave, network) {
    if (!network || this.enemies.length >= this.levelConfig.maxActiveThreats) {
      return null;
    }

    const entryNodes = network.getEntryNodes();
    if (entryNodes.length === 0) {
      return null;
    }

    const coreNodes = network.getCoreNodes();
    const targetNode = coreNodes[0] || network.nodes[network.nodes.length - 1];
    if (!targetNode) {
      return null;
    }

    const explicitEntry = wave.entryNodeId ? network.getNodeById(wave.entryNodeId) : null;
    const entryNode = explicitEntry || entryNodes[this.spawnCounter % entryNodes.length];

    const path = network.findPath(entryNode.id, targetNode.id, this.spawnCounter);
    if (path.length === 0) {
      return null;
    }

    const rawType = Array.isArray(wave.threatTypes) && wave.threatTypes.length > 0
      ? wave.threatTypes[this.spawnCounter % wave.threatTypes.length]
      : wave.threatType || THREAT_TYPES.BASIC;
    const normalizedType = normalizeThreatType(rawType);
    const type = this.allowedThreatTypes.has(normalizedType)
      ? normalizedType
      : [...this.allowedThreatTypes][0] || THREAT_TYPES.BASIC;
    const preset = THREAT_PRESETS[type] || THREAT_PRESETS[THREAT_TYPES.BASIC];

    const speed = Math.round((wave.speed ?? preset.speed) * this.levelConfig.speedMultiplier);
    const maxHealth = Math.round((wave.health ?? preset.maxHealth) * this.levelConfig.healthMultiplier);
    const attackStrength = Math.round(
      (wave.attackStrength ?? preset.attackStrength) * this.levelConfig.attackMultiplier
    );

    this.spawnCounter += 1;

    return this.spawn({
      type,
      x: entryNode.x,
      y: entryNode.y,
      speed,
      maxHealth,
      attackStrength,
      path,
      pathIndex: path.length > 1 ? 1 : 0,
    });
  }

  /**
   * Get all currently active threats.
   * @returns {CyberThreat[]}
   */
  getActiveThreats() {
    return this.enemies.filter((threat) => threat.isAlive());
  }

  /**
   * Count active threats without allocating a temporary array.
   * @returns {number}
   */
  getActiveThreatCount() {
    let count = 0;
    for (let i = 0; i < this.enemies.length; i += 1) {
      if (this.enemies[i].isAlive()) {
        count += 1;
      }
    }
    return count;
  }

  /**
   * Return total number of threats configured across all waves in this level.
   * @returns {number}
   */
  getTotalWaveThreats() {
    return this.waves.reduce((sum, wave) => sum + Math.max(0, wave.count ?? 0), 0);
  }

  /**
   * Count threats still queued to spawn in the current and remaining waves.
   * @returns {number}
   */
  getQueuedThreatCount() {
    if (this.waves.length === 0 || this.waveIndex >= this.waves.length) {
      return 0;
    }

    let queued = Math.max(0, (this.waves[this.waveIndex].count ?? 0) - this.waveSpawned);
    for (let i = this.waveIndex + 1; i < this.waves.length; i += 1) {
      queued += Math.max(0, this.waves[i].count ?? 0);
    }
    return queued;
  }

  /**
   * Return live active, queued, and total incoming threat counts for HUD telemetry.
   * @returns {{ active: number, queued: number, total: number }}
   */
  getIncomingThreatCount() {
    const active = this.getActiveThreatCount();
    const queued = this.getQueuedThreatCount();
    return {
      active,
      queued,
      total: active + queued,
    };
  }

  /**
   * Summarize wave and threat-clearance objective progress for the active level.
   * @param {object | null} [target] - Optional scratch object populated in-place to avoid per-frame allocations.
   * @returns {{
   *   currentWave: number,
   *   totalWaves: number,
   *   clearedThreats: number,
   *   totalThreats: number,
   *   remainingThreats: number,
   *   awaitingLaunch: boolean
   * }}
   */
  getObjectiveProgress(target = null) {
    const totalWaves = this.waves.length;
    const currentWave =
      totalWaves === 0 ? 0 : Math.min(totalWaves, this.waveIndex + 1);
    const totalThreats = this.getTotalWaveThreats();
    const remainingThreats = this.getActiveThreatCount() + this.getQueuedThreatCount();
    const clearedThreats = Math.max(0, totalThreats - remainingThreats);

    const out = target || {
      currentWave: 0,
      totalWaves: 0,
      clearedThreats: 0,
      totalThreats: 0,
      remainingThreats: 0,
      awaitingLaunch: false,
    };
    out.currentWave = currentWave;
    out.totalWaves = totalWaves;
    out.clearedThreats = clearedThreats;
    out.totalThreats = totalThreats;
    out.remainingThreats = remainingThreats;
    out.awaitingLaunch = this.awaitingLaunch;
    return out;
  }

  /**
   * Check whether all configured waves have finished spawning and no threats or destruction effects remain active.
   * @returns {boolean}
   */
  areAllWavesCleared() {
    return (
      this.waves.length > 0 &&
      this.waveIndex >= this.waves.length &&
      this.enemies.length === 0 &&
      this.destructionEffects.length === 0
    );
  }

  /**
   * Advance wave spawning timers, update delta-time movement, and remove inactive threats.
   * @param {number} dt
   * @param {import('./network.js').Network | null} [network=null]
   */
  update(dt, network = null) {
    if (dt <= 0) return;

    this.updateWaveSpawning(dt, network);
    this.updateThreatMovement(dt, network);
    this.detectNodeCollisions(network);
    this.cleanupInactiveThreats();
    this.updateDestructionEffects(dt);
  }

  /**
   * Advance visual burst animations for destroyed threats and recycle expired effects in-place.
   * @param {number} dt
   */
  updateDestructionEffects(dt) {
    const effects = this.destructionEffects;
    if (effects.length === 0) return;

    let write = 0;
    for (let i = 0; i < effects.length; i += 1) {
      const effect = effects[i];
      effect.timer = Math.max(0, effect.timer - dt);
      if (effect.timer > 0) {
        effects[write] = effect;
        write += 1;
      } else if (this._effectPool.length < MAX_DESTRUCTION_EFFECTS) {
        this._effectPool.push(effect);
      }
    }
    effects.length = write;
  }

  /**
   * Spawn a short-lived pooled visual burst where a threat was destroyed by firewall defense.
   * @param {CyberThreat} threat
   */
  spawnDestructionEffect(threat) {
    if (!threat) return;
    if (this.destructionEffects.length >= MAX_DESTRUCTION_EFFECTS) {
      const recycled = this.destructionEffects.shift();
      if (recycled && this._effectPool.length < MAX_DESTRUCTION_EFFECTS) {
        this._effectPool.push(recycled);
      }
    }

    const effect = this._effectPool.pop() || {
      x: 0,
      y: 0,
      radius: 0,
      color: COLORS.cyan,
      reward: 0,
      timer: 0,
      duration: 0.45,
    };
    effect.x = threat.x;
    effect.y = threat.y;
    effect.radius = threat.radius;
    effect.color = threat.color || COLORS.cyan;
    effect.reward = threat.reward || 0;
    effect.timer = 0.45;
    effect.duration = 0.45;
    this.destructionEffects.push(effect);
  }

  /**
   * Check whether the currently active wave is flagged as the final assault wave.
   * @returns {boolean}
   */
  isFinalWaveActive() {
    const activeWave = this.waves[this.waveIndex];
    return Boolean(activeWave && activeWave.isFinalWave && !this.awaitingLaunch);
  }

  /**
   * Process configurable wave spawn intervals without exceeding active threat limits.
   * @param {number} dt
   * @param {import('./network.js').Network | null} network
   */
  updateWaveSpawning(dt, network) {
    if (
      !network ||
      this.spawningStopped ||
      this.awaitingLaunch ||
      this.waveIndex >= this.waves.length
    ) {
      return;
    }

    if (this.waveDelayTimer > 0) {
      this.waveDelayTimer = Math.max(0, this.waveDelayTimer - dt);
      return;
    }

    const currentWave = this.waves[this.waveIndex];
    if (currentWave.isFinalWave && !this._finalWaveEmitted) {
      this._finalWaveEmitted = true;
      if (this.eventBus) {
        this.eventBus.emit('wave:final', { wave: currentWave });
      }
    }
    const targetCount = currentWave.count ?? 0;

    if (this.waveSpawned >= targetCount) {
      this.waveIndex += 1;
      this.waveSpawned = 0;
      if (this.waveIndex < this.waves.length) {
        this.waveDelayTimer = this.waves[this.waveIndex].delay ?? this.levelConfig.waveDelay;
      }
      return;
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const interval = Math.max(MIN_SPAWN_INTERVAL, currentWave.interval ?? 1.5);
      const requestedBurst = currentWave.simultaneousCount ?? currentWave.burstCount ?? 1;
      const burstSize = Math.max(1, Math.min(targetCount - this.waveSpawned, requestedBurst));
      let spawnedInBurst = 0;

      for (let i = 0; i < burstSize; i += 1) {
        const spawned = this.spawnFromWave(currentWave, network);
        if (!spawned) break;
        this.waveSpawned += 1;
        spawnedInBurst += 1;
      }

      if (spawnedInBurst > 0) {
        this.spawnTimer = interval;
      } else {
        // Retry shortly if throttled by maxActiveThreats cap
        this.spawnTimer = 0.25;
      }
    }
  }

  /**
   * Advance all active threats smoothly along their network paths.
   * @param {number} dt
   * @param {import('./network.js').Network | null} network
   */
  updateThreatMovement(dt, network) {
    if (!network) return;

    for (const threat of this.enemies) {
      if (!threat || !threat.isAlive()) continue;

      threat.updateMovement(dt, network, (movedThreat, node) => {
        if (!movedThreat || !node || node.isDestroyed()) return;
        const isCore = node.type === 'core';
        const isFinalTarget =
          isCore ||
          movedThreat.consumeOnImpact ||
          movedThreat.pathIndex >= movedThreat.path.length - 1;

        if (node.type !== 'entry' && movedThreat.canDamageNode(node.id)) {
          this.emitCollision(movedThreat, node, isCore, isFinalTarget);
        }
      });
    }
  }

  /**
   * Perform efficient radius-based collision detection between active threats and network nodes.
   * Accounts for different threat and node sizes and skips destroyed/invalid references without array allocations.
   * @param {import('./network.js').Network | null} network
   */
  detectNodeCollisions(network) {
    if (!network || !Array.isArray(network.nodes) || this.enemies.length === 0) {
      return;
    }

    const nodes = network.nodes;
    for (let i = 0; i < this.enemies.length; i += 1) {
      const threat = this.enemies[i];
      if (!threat || !threat.isAlive()) continue;

      for (let j = 0; j < nodes.length; j += 1) {
        const node = nodes[j];
        if (!node || node.type === 'entry' || node.isDestroyed() || node.id === threat.spawnNodeId) {
          continue;
        }

        if (entitiesCollide(threat, node)) {
          if (!threat.canDamageNode(node.id)) continue;

          const isCore = node.type === 'core';
          const isFinalTarget =
            isCore ||
            threat.consumeOnImpact ||
            node.id === threat.path[threat.path.length - 1];

          this.emitCollision(threat, node, isCore, isFinalTarget);

          if (!threat.isAlive()) {
            break;
          }
        }
      }
    }
  }

  /**
   * Emit a unified collision event onto the EventBus.
   * @param {CyberThreat} threat
   * @param {import('./network.js').NetworkNode} node
   * @param {boolean} isCore
   * @param {boolean} isFinalTarget
   */
  emitCollision(threat, node, isCore, isFinalTarget) {
    if (!this.eventBus || !threat || !node) return;
    this.eventBus.emit('threat:collision', {
      threat,
      node,
      isCore,
      isFinalTarget,
    });
  }

  /**
   * Remove inactive/neutralized/completed threats in-place and recycle them into the object pool.
   */
  cleanupInactiveThreats() {
    const enemies = this.enemies;
    if (enemies.length === 0) return;

    let write = 0;
    for (let i = 0; i < enemies.length; i += 1) {
      const threat = enemies[i];
      if (threat.isAlive()) {
        enemies[write] = threat;
        write += 1;
      } else {
        if (threat.neutralized) {
          this.spawnDestructionEffect(threat);
        }
        this.releaseToPool(threat);
        if (this.eventBus) {
          this.eventBus.emit('threat:removed', { threat });
        }
      }
    }
    enemies.length = write;
  }

  /**
   * Render all active cyber threats with distinct per-category visuals and destruction bursts.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} [elapsedTime=0]
   */
  render(ctx, elapsedTime = 0) {
    if (!ctx) return;

    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5.5);
    ctx.save();

    for (const threat of this.enemies) {
      if (!threat.isAlive()) continue;

      const glowColor =
        threat.type === THREAT_TYPES.BASIC
          ? 'rgba(255, 122, 26, 0.46)'
          : threat.type === THREAT_TYPES.HEAVY
            ? 'rgba(220, 38, 38, 0.52)'
            : 'rgba(255, 46, 76, 0.48)';

      drawGlowEffect(
        ctx,
        threat.x,
        threat.y,
        1,
        threat.radius * 2.5,
        glowColor,
        'rgba(255, 46, 76, 0)'
      );

      this.renderThreatSymbol(ctx, threat, pulse);

      // Brief violet deflection halo when temporarily obstructed by a moving blocker
      if (threat.redirectFlashTimer > 0) {
        const deflectAlpha = Math.min(1, threat.redirectFlashTimer / 0.48);
        ctx.beginPath();
        ctx.arc(threat.x, threat.y, threat.radius + 4, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(216, 180, 254, ${(0.85 * deflectAlpha).toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Mini health bar above damaged threats
      if (threat.health < threat.maxHealth) {
        this._threatBarOptions.width = threat.type === THREAT_TYPES.HEAVY ? 30 : 24;
        this._threatBarOptions.fillColor = threat.color || COLORS.danger;
        drawNodeHealthBar(
          ctx,
          threat.x,
          threat.y - threat.radius - 10,
          threat.health,
          threat.maxHealth,
          this._threatBarOptions
        );
      }
    }

    this.renderDestructionEffects(ctx);
    ctx.restore();
  }

  /**
   * Draw category-specific geometry and symbols for BASIC, FAST, and HEAVY threats.
   * @param {CanvasRenderingContext2D} ctx
   * @param {CyberThreat} threat
   * @param {number} pulse
   */
  renderThreatSymbol(ctx, threat, pulse) {
    const r = threat.radius;
    ctx.save();
    ctx.translate(threat.x, threat.y);
    ctx.rotate(threat.angle);

    if (threat.shape === 'octagon') {
      // HEAVY ATTACK: armored octagon hull + inner cross emblem
      drawPolygonPath(ctx, 0, 0, r, 8, Math.PI / 8);
      ctx.fillStyle = threat.color;
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = `rgba(254, 202, 202, ${(0.65 + pulse * 0.35).toFixed(2)})`;
      ctx.stroke();

      const mark = r * 0.45;
      ctx.strokeStyle = threat.coreColor;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-mark, -mark);
      ctx.lineTo(mark, mark);
      ctx.moveTo(mark, -mark);
      ctx.lineTo(-mark, mark);
      ctx.stroke();
    } else if (threat.shape === 'chevron') {
      // FAST ATTACK: sleek dart chevron + trailing speed wake lines
      ctx.strokeStyle = 'rgba(255, 46, 76, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, -r * 0.45);
      ctx.lineTo(-r * 1.65, -r * 0.45);
      ctx.moveTo(-r * 0.9, r * 0.45);
      ctx.lineTo(-r * 1.65, r * 0.45);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(r * 1.35, 0);
      ctx.lineTo(-r * 0.65, -r * 0.85);
      ctx.lineTo(-r * 0.25, 0);
      ctx.lineTo(-r * 0.65, r * 0.85);
      ctx.closePath();
      ctx.fillStyle = threat.color;
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = `rgba(255, 224, 210, ${(0.6 + pulse * 0.35).toFixed(2)})`;
      ctx.stroke();
    } else {
      // BASIC ATTACK: balanced orange diamond + inner square core
      drawPolygonPath(ctx, 0, 0, r * 1.05, 4, 0);
      ctx.fillStyle = threat.color;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = `rgba(255, 237, 213, ${(0.58 + pulse * 0.38).toFixed(2)})`;
      ctx.stroke();

      const coreSize = Math.max(3, r * 0.48);
      ctx.fillStyle = threat.coreColor;
      ctx.fillRect(-coreSize / 2, -coreSize / 2, coreSize, coreSize);
    }

    ctx.restore();
  }

  /**
   * Render shockwave rings and digital sparks when threats are destroyed.
   * @param {CanvasRenderingContext2D} ctx
   */
  renderDestructionEffects(ctx) {
    if (this.destructionEffects.length === 0) return;

    for (const effect of this.destructionEffects) {
      const progress = 1 - Math.min(1, effect.timer / effect.duration);
      const alpha = Math.max(0, 1 - progress);
      const ringRadius = effect.radius + progress * 22;

      ctx.save();
      drawGlowEffect(
        ctx,
        effect.x,
        effect.y,
        1,
        ringRadius + 6,
        `rgba(0, 229, 255, ${(0.4 * alpha).toFixed(2)})`,
        'rgba(0, 229, 255, 0)'
      );

      // Brief bright core flash immediately upon neutralization
      if (progress < 0.35) {
        const coreAlpha = Math.max(0, 1 - progress / 0.35);
        ctx.fillStyle = `rgba(224, 250, 255, ${coreAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(effect.x, effect.y, Math.max(2, effect.radius * (1 - progress)), 0, Math.PI * 2);
        ctx.fill();
      }

      // Expanding neutralization shockwave
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, ringRadius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(0, 229, 255, ${(0.85 * alpha).toFixed(2)})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Radiating digital sparks
      const sparkCount = 6;
      ctx.fillStyle = `rgba(254, 215, 170, ${alpha.toFixed(2)})`;
      for (let i = 0; i < sparkCount; i += 1) {
        const angle = (i * Math.PI * 2) / sparkCount + progress * 0.6;
        const dist = effect.radius * 0.6 + progress * 20;
        const sx = effect.x + Math.cos(angle) * dist;
        const sy = effect.y + Math.sin(angle) * dist;
        ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
      }

      // Floating reward indicator
      if (effect.reward > 0) {
        ctx.font = '700 11px ui-monospace, "Cascadia Code", Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = `rgba(103, 232, 249, ${alpha.toFixed(2)})`;
        ctx.fillText(`+${effect.reward}`, effect.x, effect.y - 10 - progress * 14);
      }

      ctx.restore();
    }
  }
}
