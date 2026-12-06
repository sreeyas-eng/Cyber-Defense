import { clamp } from './utils.js';

/**
 * Manages player state including firewall resource budget and system integrity.
 */
export class Player {
  /**
   * @param {object} [options]
   * @param {number} [options.startingResources=100]
   * @param {number} [options.maxIntegrity=100]
   */
  constructor({ startingResources = 100, maxIntegrity = 100 } = {}) {
    this.startingResources = startingResources;
    this.maxIntegrity = maxIntegrity;
    this.resources = startingResources;
    this.integrity = maxIntegrity;
    this.score = 0;
  }

  /**
   * Reset player state for a new game or level.
   */
  reset() {
    this.resources = this.startingResources;
    this.integrity = this.maxIntegrity;
    this.score = 0;
  }

  /**
   * Spend firewall resources if available.
   * @param {number} cost
   * @returns {boolean}
   */
  spendResources(cost) {
    if (cost < 0 || this.resources < cost) {
      return false;
    }
    this.resources -= cost;
    return true;
  }

  /**
   * Apply damage to overall network integrity.
   * @param {number} amount
   */
  takeDamage(amount) {
    this.integrity = clamp(this.integrity - Math.max(0, amount), 0, this.maxIntegrity);
  }
}
