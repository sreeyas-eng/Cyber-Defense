import { COLORS } from './utils.js';

/**
 * Represents a single node in the defended network topology.
 */
export class NetworkNode {
  /**
   * @param {object} config
   * @param {string} config.id
   * @param {number} config.x
   * @param {number} config.y
   * @param {string} [config.type='relay'] - 'entry' | 'relay' | 'core'
   */
  constructor({ id, x, y, type = 'relay' }) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.type = type;
    this.radius = type === 'core' ? 24 : 16;
  }
}

/**
 * Manages network nodes and links forming the strategy map.
 */
export class Network {
  constructor() {
    /** @type {NetworkNode[]} */
    this.nodes = [];
    /** @type {Array<[string, string]>} */
    this.links = [];
  }

  /**
   * Load nodes and edges from level configuration.
   * @param {{ nodes?: Array<object>, links?: Array<[string, string]> }} topology
   */
  loadTopology(topology = {}) {
    this.nodes = (topology.nodes || []).map((node) => new NetworkNode(node));
    this.links = [...(topology.links || [])];
  }

  /**
   * Find a node by its identifier.
   * @param {string} id
   * @returns {NetworkNode | undefined}
   */
  getNodeById(id) {
    return this.nodes.find((node) => node.id === id);
  }

  /**
   * Update network state per frame.
   * @param {number} _dt
   */
  update(_dt) {
    // Placeholder for future packet routing and node health updates.
  }

  /**
   * Render network links and nodes onto the canvas.
   * @param {CanvasRenderingContext2D} ctx
   */
  render(ctx) {
    ctx.save();

    // Render links
    ctx.strokeStyle = COLORS.cyanSoft;
    ctx.lineWidth = 2;
    for (const [fromId, toId] of this.links) {
      const from = this.getNodeById(fromId);
      const to = this.getNodeById(toId);
      if (!from || !to) continue;

      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }

    // Render nodes
    for (const node of this.nodes) {
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
      ctx.fillStyle = '#0d1526';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = node.type === 'core' ? COLORS.green : COLORS.cyan;
      ctx.stroke();
    }

    ctx.restore();
  }
}
