import { createId } from './utils.js';

/**
 * Represents a firewall unit allocated to a network node.
 */
export class Firewall {
  /**
   * @param {object} config
   * @param {string} [config.id]
   * @param {string} config.nodeId
   * @param {number} [config.level=1]
   * @param {number} [config.strength=10]
   */
  constructor({ id, nodeId, level = 1, strength = 10 }) {
    this.id = id || createId('fw');
    this.nodeId = nodeId;
    this.level = level;
    this.strength = strength;
  }
}

/**
 * Manages deployed firewalls and resource allocation across the network.
 */
export class FirewallManager {
  constructor() {
    /** @type {Firewall[]} */
    this.firewalls = [];
  }

  /**
   * Clear all deployed firewalls.
   */
  reset() {
    this.firewalls = [];
  }

  /**
   * Deploy a firewall onto a target node.
   * @param {string} nodeId
   * @returns {Firewall}
   */
  deploy(nodeId) {
    const firewall = new Firewall({ nodeId });
    this.firewalls.push(firewall);
    return firewall;
  }

  /**
   * Update active firewalls per frame.
   * @param {number} _dt
   */
  update(_dt) {
    // Placeholder for future firewall defense logic.
  }

  /**
   * Render active firewall indicators.
   * @param {CanvasRenderingContext2D} _ctx
   * @param {number} [_elapsedTime=0]
   */
  render(_ctx, _elapsedTime = 0) {
    // Placeholder for future firewall rendering.
  }
}
