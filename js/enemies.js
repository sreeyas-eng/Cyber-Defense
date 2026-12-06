import { COLORS, createId } from './utils.js';
import { drawGlowEffect } from './renderer.js';

export const THREAT_TYPES = Object.freeze({
  MALWARE: 'malware',
  DDOS: 'ddos',
  WORM: 'worm',
  RANSOMWARE: 'ransomware',
});

export const THREAT_PRESETS = Object.freeze({
  [THREAT_TYPES.MALWARE]: Object.freeze({
    speed: 65,
    maxHealth: 40,
    damage: 10,
    reward: 15,
    radius: 7,
    color: '#f97316',
  }),
  [THREAT_TYPES.DDOS]: Object.freeze({
    speed: 95,
    maxHealth: 25,
    damage: 6,
    reward: 10,
    radius: 6,
    color: '#ef4444',
  }),
  [THREAT_TYPES.WORM]: Object.freeze({
    speed: 75,
    maxHealth: 60,
    damage: 14,
    reward: 20,
    radius: 8,
    color: '#eab308',
  }),
  [THREAT_TYPES.RANSOMWARE]: Object.freeze({
    speed: 45,
    maxHealth: 120,
    damage: 25,
    reward: 35,
    radius: 10,
    color: '#ec4899',
  }),
});

/**
 * Reusable data structure representing an incoming cyber threat packet.
 */
export class CyberThreat {
  /**
   * @param {object} config
   * @param {string} [config.id]
   * @param {string} [config.type='malware']
   * @param {number} [config.x=0]
   * @param {number} [config.y=0]
   * @param {number} [config.speed]
   * @param {number} [config.maxHealth]
   * @param {number} [config.damage]
   * @param {number} [config.reward]
   * @param {number} [config.radius]
   * @param {string} [config.color]
   * @param {string[]} [config.path=[]]
   */
  constructor(config = {}) {
    this.id = config.id || createId('threat');
    this.reset(config);
  }

  /**
   * Initialize or re-initialize this threat instance for reuse.
   * @param {object} [config]
   */
  reset(config = {}) {
    const type = config.type || THREAT_TYPES.MALWARE;
    const preset = THREAT_PRESETS[type] || THREAT_PRESETS[THREAT_TYPES.MALWARE];

    this.type = type;
    this.x = config.x ?? 0;
    this.y = config.y ?? 0;
    this.speed = config.speed ?? preset.speed;
    this.maxHealth = config.maxHealth ?? preset.maxHealth;
    this.health = this.maxHealth;
    this.damage = config.damage ?? preset.damage;
    this.reward = config.reward ?? preset.reward;
    this.radius = config.radius ?? preset.radius;
    this.color = config.color ?? preset.color ?? COLORS.danger;

    this.path = Array.isArray(config.path) ? [...config.path] : [];
    this.pathIndex = 0;

    this.active = true;
    this.neutralized = false;
    this.reachedCore = false;
  }

  /**
   * Assign a route of node identifiers for the threat to traverse.
   * @param {string[]} nodeIds
   */
  setPath(nodeIds) {
    this.path = Array.isArray(nodeIds) ? [...nodeIds] : [];
    this.pathIndex = 0;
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
    return this.active && !this.neutralized && this.health > 0;
  }
}

export { CyberThreat as CyberAttack };

/**
 * Manages cyberattack waves, spawning, and active threat entities.
 */
export class EnemyManager {
  /**
   * @param {object} [options]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   */
  constructor({ eventBus = null } = {}) {
    /** @type {CyberThreat[]} */
    this.enemies = [];
    this.eventBus = eventBus;
  }

  /**
   * Remove all active threats.
   */
  reset() {
    this.enemies = [];
  }

  /**
   * Create and register a new cyber threat entity.
   * @param {object} config
   * @returns {CyberThreat}
   */
  spawn(config) {
    const threat = new CyberThreat(config);
    this.enemies.push(threat);

    if (this.eventBus) {
      this.eventBus.emit('threat:spawned', { threat });
    }

    return threat;
  }

  /**
   * Get all currently active threats.
   * @returns {CyberThreat[]}
   */
  getActiveThreats() {
    return this.enemies.filter((threat) => threat.isAlive());
  }

  /**
   * Update all active cyber threats per frame.
   * @param {number} _dt
   */
  update(_dt) {
    // Placeholder for future threat movement and pathfinding updates.
  }

  /**
   * Render all active cyber threats with red cyberattack indicators.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} [elapsedTime=0]
   */
  render(ctx, elapsedTime = 0) {
    if (!ctx || this.enemies.length === 0) return;

    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5);
    ctx.save();

    for (const threat of this.enemies) {
      if (!threat.isAlive()) continue;

      drawGlowEffect(
        ctx,
        threat.x,
        threat.y,
        1,
        threat.radius * 2.4,
        'rgba(255, 59, 92, 0.45)',
        'rgba(255, 59, 92, 0)'
      );

      // Diamond threat silhouette
      const r = threat.radius;
      ctx.beginPath();
      ctx.moveTo(threat.x, threat.y - r);
      ctx.lineTo(threat.x + r, threat.y);
      ctx.lineTo(threat.x, threat.y + r);
      ctx.lineTo(threat.x - r, threat.y);
      ctx.closePath();
      ctx.fillStyle = threat.color || COLORS.danger;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = `rgba(255, 210, 218, ${(0.55 + pulse * 0.4).toFixed(2)})`;
      ctx.stroke();
    }

    ctx.restore();
  }
}
