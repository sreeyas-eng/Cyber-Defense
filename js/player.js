import { clamp } from './utils.js';

/**
 * Manages player state including configurable firewall resource pool,
 * allocated unit tracking, score, defended attacks, and system integrity.
 */
export class Player {
  /**
   * @param {object} [options]
   * @param {number} [options.startingResources=100]
   * @param {number} [options.maxResources]
   * @param {number} [options.maxIntegrity=100]
   * @param {number} [options.initialScore=0]
   */
  constructor({
    startingResources = 100,
    maxResources,
    maxIntegrity = 100,
    initialScore = 0,
  } = {}) {
    this.startingResources = Math.max(0, startingResources);
    this.maxResources = Math.max(this.startingResources, maxResources ?? this.startingResources);
    this.maxIntegrity = Math.max(1, maxIntegrity);
    this.initialScore = Math.max(0, initialScore);

    this.resources = this.startingResources;
    this.allocatedResources = 0;
    this.integrity = this.maxIntegrity;
    this.score = this.initialScore;
    this.defendedAttacks = 0;
    /** @type {string | null} */
    this.selectedNodeId = null;
  }

  /**
   * Reconfigure resource limits for a new level while keeping values non-negative.
   * @param {object} config
   * @param {number} config.startingResources
   * @param {number} [config.maxResources]
   * @param {number} [config.maxIntegrity=100]
   */
  configureForLevel({ startingResources, maxResources, maxIntegrity = 100 }) {
    this.startingResources = Math.max(0, startingResources);
    this.maxResources = Math.max(this.startingResources, maxResources ?? this.startingResources);
    this.resources = clamp(this.startingResources, 0, this.maxResources);
    this.allocatedResources = 0;
    this.maxIntegrity = Math.max(1, maxIntegrity);
    this.integrity = this.maxIntegrity;
    this.selectedNodeId = null;
  }

  /**
   * Reset player state for a new game or level.
   */
  reset() {
    this.resources = clamp(this.startingResources, 0, this.maxResources);
    this.allocatedResources = 0;
    this.integrity = this.maxIntegrity;
    this.score = this.initialScore;
    this.defendedAttacks = 0;
    this.selectedNodeId = null;
  }

  /**
   * Track the currently selected network node identifier.
   * @param {string | null} nodeId
   */
  setSelectedNodeId(nodeId) {
    this.selectedNodeId = nodeId || null;
  }

  /**
   * Retrieve the currently selected node identifier.
   * @returns {string | null}
   */
  getSelectedNodeId() {
    return this.selectedNodeId;
  }

  /**
   * Check whether the player has enough available firewall resources.
   * @param {number} cost
   * @returns {boolean}
   */
  canAfford(cost) {
    return Number.isFinite(cost) && cost >= 0 && this.resources >= cost;
  }

  /**
   * Spend firewall resources if available, preventing negative values.
   * @param {number} cost
   * @returns {boolean}
   */
  spendResources(cost) {
    if (!this.canAfford(cost)) {
      return false;
    }
    this.resources = clamp(this.resources - cost, 0, this.maxResources);
    this.allocatedResources += cost;
    return true;
  }

  /**
   * Refund firewall resources when a firewall is removed, clamped to maxResources.
   * @param {number} refundAmount
   * @param {number} [releasedAllocation=refundAmount]
   * @returns {number} Actual resource units added back to available pool.
   */
  refundResources(refundAmount, releasedAllocation = refundAmount) {
    const safeRefund = Math.max(0, Number.isFinite(refundAmount) ? refundAmount : 0);
    const safeReleased = Math.max(0, Number.isFinite(releasedAllocation) ? releasedAllocation : 0);

    const before = this.resources;
    this.resources = clamp(this.resources + safeRefund, 0, this.maxResources);
    this.allocatedResources = Math.max(0, this.allocatedResources - safeReleased);
    return this.resources - before;
  }

  /**
   * Release tracked allocation when a protected node is destroyed without refunding units.
   * @param {number} amount
   */
  releaseLostAllocation(amount) {
    const safeAmount = Math.max(0, Number.isFinite(amount) ? amount : 0);
    this.allocatedResources = Math.max(0, this.allocatedResources - safeAmount);
  }

  /**
   * Synchronize player total score from ScoreManager.
   * @param {number} score
   */
  setScore(score) {
    this.score = Math.max(0, Math.round(Number.isFinite(score) ? score : 0));
  }

  /**
   * Record a successfully neutralized cyber threat, awarding score and bounded resource recovery.
   * @param {number} [scoreReward=10]
   * @param {number} [resourceBonus=0]
   */
  recordDefendedAttack(scoreReward = 10, resourceBonus = 0) {
    this.defendedAttacks += 1;
    this.score += Math.max(0, scoreReward);
    if (resourceBonus > 0) {
      this.resources = clamp(this.resources + resourceBonus, 0, this.maxResources);
    }
  }

  /**
   * Apply damage to overall network integrity.
   * @param {number} amount
   */
  takeDamage(amount) {
    this.integrity = clamp(this.integrity - Math.max(0, amount), 0, this.maxIntegrity);
  }
}
