/**
 * Represents an incoming cyberattack threat packet.
 */
export class CyberAttack {
  /**
   * @param {object} config
   * @param {string} config.type
   * @param {number} config.x
   * @param {number} config.y
   * @param {number} [config.speed=60]
   * @param {number} [config.damage=10]
   */
  constructor({ type, x, y, speed = 60, damage = 10 }) {
    this.type = type;
    this.x = x;
    this.y = y;
    this.speed = speed;
    this.damage = damage;
    this.active = true;
  }
}

/**
 * Manages cyberattack waves, spawning, and movement along network paths.
 */
export class EnemyManager {
  constructor() {
    /** @type {CyberAttack[]} */
    this.enemies = [];
  }

  /**
   * Remove all active threats.
   */
  reset() {
    this.enemies = [];
  }

  /**
   * Spawn a new cyberattack entity.
   * @param {object} config
   * @returns {CyberAttack}
   */
  spawn(config) {
    const attack = new CyberAttack(config);
    this.enemies.push(attack);
    return attack;
  }

  /**
   * Update all active cyberattacks per frame.
   * @param {number} _dt
   */
  update(_dt) {
    // Placeholder for future enemy pathing and wave updates.
  }

  /**
   * Render all active cyberattacks.
   * @param {CanvasRenderingContext2D} _ctx
   */
  render(_ctx) {
    // Placeholder for future cyberattack rendering.
  }
}
