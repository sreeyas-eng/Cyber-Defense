/**
 * Balanced scoring constants for rewards and penalties across Cyber Defense.
 */
export const SCORE_RULES = Object.freeze({
  nodeDefenseBase: 10,
  nodeDefenseMitigationFactor: 0.5,
  defaultAttackPreventedReward: 15,
  nodeHealthMaxBonus: 25,
  levelCompletionBase: 150,
  unusedResourceMultiplier: 2,
  destroyedRelayPenalty: 60,
  destroyedCriticalPenalty: 90,
  destroyedCorePenalty: 100,
  unmitigatedHitPenalty: 8,
  coreBreachPenalty: 25,
});

/**
 * Create a clean per-level score breakdown structure.
 * @param {number} levelId
 * @returns {object}
 */
function createEmptyLevelScore(levelId) {
  return {
    levelId,
    nodeDefensePoints: 0,
    attackPreventedPoints: 0,
    nodeHealthBonus: 0,
    levelCompletionBonus: 0,
    unusedResourceBonus: 0,
    penalties: 0,
    rawTotal: 0,
    score: 0,
    defendedCount: 0,
    preventedCount: 0,
    destroyedNodesCount: 0,
    failedDefenseCount: 0,
    completed: false,
  };
}

/**
 * Manages level-specific scores, total multi-level score, event deduplication,
 * and deterministic resets during replay.
 */
export class ScoreManager {
  /**
   * @param {object} [options]
   * @param {number} [options.levelCount=3]
   * @param {import('./events.js').EventBus | null} [options.eventBus=null]
   */
  constructor({ levelCount = 3, eventBus = null } = {}) {
    this.levelCount = Math.max(1, levelCount);
    this.eventBus = eventBus;
    /** @type {Map<number, object>} */
    this.levelScores = new Map();
    /** @type {Set<string>} */
    this.processedEvents = new Set();
    this.resetAll();
  }

  /**
   * Reset all level scores, totals, and event deduplication state for a fresh playthrough.
   */
  resetAll() {
    this.levelScores.clear();
    this.processedEvents.clear();
    for (let id = 1; id <= this.levelCount; id += 1) {
      this.levelScores.set(id, createEmptyLevelScore(id));
    }
  }

  /**
   * Reset scoring from a specific level onward (useful when replaying from an intermediate level
   * while preserving earlier completed level scores).
   * @param {number} startLevelId
   */
  resetFromLevel(startLevelId) {
    const safeStart = Math.max(1, Math.floor(startLevelId));
    if (safeStart <= 1) {
      this.resetAll();
      return;
    }

    for (let id = safeStart; id <= this.levelCount; id += 1) {
      this.levelScores.set(id, createEmptyLevelScore(id));
      const prefix = `:L${id}:`;
      for (const key of this.processedEvents) {
        if (key.includes(prefix) || key.endsWith(`:L${id}`)) {
          this.processedEvents.delete(key);
        }
      }
    }
  }

  /**
   * Retrieve or initialize the mutable score record for a specific level.
   * @param {number} levelId
   * @returns {object}
   */
  ensureLevelRecord(levelId) {
    const safeId = Math.max(1, Math.floor(levelId || 1));
    if (!this.levelScores.has(safeId)) {
      this.levelScores.set(safeId, createEmptyLevelScore(safeId));
    }
    return this.levelScores.get(safeId);
  }

  /**
   * Recalculate clamped non-negative level score from its itemized delta components.
   * @param {object} record
   */
  recalculateRecord(record) {
    const gross =
      record.nodeDefensePoints +
      record.attackPreventedPoints +
      record.nodeHealthBonus +
      record.levelCompletionBonus +
      record.unusedResourceBonus;

    record.rawTotal = gross - record.penalties;
    record.score = Math.max(0, Math.round(record.rawTotal));
  }

  /**
   * Award points once when a protected non-core node mitigates an incoming attack.
   * @param {number} levelId
   * @param {{ id?: string }} threat
   * @param {{ id?: string, type?: string }} node
   * @param {number} [blockedDamage=0]
   * @returns {number} Points awarded (0 if duplicate or invalid).
   */
  awardNodeDefense(levelId, threat, node, blockedDamage = 0) {
    if (!threat?.id || !node?.id) return 0;

    const eventKey = `nodeDefense:L${levelId}:${threat.id}:${node.id}`;
    if (this.processedEvents.has(eventKey)) {
      return 0;
    }
    this.processedEvents.add(eventKey);

    const points = Math.max(
      1,
      Math.round(
        SCORE_RULES.nodeDefenseBase + Math.max(0, blockedDamage) * SCORE_RULES.nodeDefenseMitigationFactor
      )
    );

    const record = this.ensureLevelRecord(levelId);
    record.nodeDefensePoints += points;
    record.defendedCount += 1;
    this.recalculateRecord(record);
    this.emitScoreChanged(levelId, 'node_defended', points);
    return points;
  }

  /**
   * Award points once when a cyber threat is neutralized before completing its attack.
   * @param {number} levelId
   * @param {{ id?: string, reward?: number }} threat
   * @returns {number} Points awarded (0 if duplicate or invalid).
   */
  awardAttackPrevented(levelId, threat) {
    if (!threat?.id) return 0;

    const eventKey = `attackPrevented:L${levelId}:${threat.id}`;
    if (this.processedEvents.has(eventKey)) {
      return 0;
    }
    this.processedEvents.add(eventKey);

    const points = Math.max(
      1,
      Math.round(
        Number.isFinite(threat.reward) && threat.reward > 0
          ? threat.reward
          : SCORE_RULES.defaultAttackPreventedReward
      )
    );

    const record = this.ensureLevelRecord(levelId);
    record.attackPreventedPoints += points;
    record.preventedCount += 1;
    this.recalculateRecord(record);
    this.emitScoreChanged(levelId, 'attack_prevented', points);
    return points;
  }

  /**
   * Award itemized end-of-level bonuses once per level for maintained node health,
   * level completion, and unused firewall resources.
   * @param {number} levelId
   * @param {object} params
   * @param {Array<object>} [params.nodes=[]]
   * @param {number} [params.unusedResources=0]
   * @returns {number} Total completion bonus awarded (0 if already awarded).
   */
  awardLevelCompletion(levelId, { nodes = [], unusedResources = 0 } = {}) {
    const safeId = Math.max(1, Math.floor(levelId || 1));
    const eventKey = `levelComplete:L${safeId}`;
    if (this.processedEvents.has(eventKey)) {
      return 0;
    }
    this.processedEvents.add(eventKey);

    const record = this.ensureLevelRecord(safeId);

    // Bonus for maintaining health on active targetable network nodes (relay + core)
    let healthBonus = 0;
    for (const node of nodes) {
      if (!node || node.type === 'entry') continue;
      const isDestroyed =
        typeof node.isDestroyed === 'function' ? node.isDestroyed() : node.health <= 0;
      if (isDestroyed || node.maxHealth <= 0) continue;

      const healthRatio = Math.max(0, Math.min(1, node.health / node.maxHealth));
      const weight = node.critical ? 1.5 : 1;
      healthBonus += Math.round(healthRatio * SCORE_RULES.nodeHealthMaxBonus * weight);
    }

    const clearBonus = SCORE_RULES.levelCompletionBase * safeId;
    const resourceBonus =
      Math.max(0, Math.round(Number.isFinite(unusedResources) ? unusedResources : 0)) *
      SCORE_RULES.unusedResourceMultiplier;

    record.nodeHealthBonus += healthBonus;
    record.levelCompletionBonus += clearBonus;
    record.unusedResourceBonus += resourceBonus;
    record.completed = true;
    this.recalculateRecord(record);

    const added = healthBonus + clearBonus + resourceBonus;
    this.emitScoreChanged(safeId, 'level_complete', added);
    return added;
  }

  /**
   * Apply penalty once when a network node is destroyed.
   * @param {number} levelId
   * @param {{ id?: string, type?: string }} node
   * @returns {number} Penalty points deducted (0 if duplicate).
   */
  applyNodeDestroyedPenalty(levelId, node) {
    if (!node?.id) return 0;

    const eventKey = `nodeDestroyed:L${levelId}:${node.id}`;
    if (this.processedEvents.has(eventKey)) {
      return 0;
    }
    this.processedEvents.add(eventKey);

    const penalty =
      node.type === 'core'
        ? SCORE_RULES.destroyedCorePenalty
        : node.critical
          ? SCORE_RULES.destroyedCriticalPenalty
          : SCORE_RULES.destroyedRelayPenalty;

    const record = this.ensureLevelRecord(levelId);
    record.penalties += penalty;
    record.destroyedNodesCount += 1;
    this.recalculateRecord(record);
    this.emitScoreChanged(levelId, 'node_destroyed', -penalty);
    return penalty;
  }

  /**
   * Apply penalty once for a failed defense event (e.g., unmitigated node hit or core breach).
   * @param {number} levelId
   * @param {{ key: string, amount?: number, reason?: string }} params
   * @returns {number} Penalty points deducted (0 if duplicate).
   */
  applyFailedDefensePenalty(levelId, { key, amount = SCORE_RULES.unmitigatedHitPenalty, reason = 'failed_defense' }) {
    if (!key) return 0;

    const eventKey = `${key}:L${levelId}`;
    if (this.processedEvents.has(eventKey)) {
      return 0;
    }
    this.processedEvents.add(eventKey);

    const penalty = Math.max(0, Math.round(amount));
    const record = this.ensureLevelRecord(levelId);
    record.penalties += penalty;
    record.failedDefenseCount += 1;
    this.recalculateRecord(record);
    this.emitScoreChanged(levelId, reason, -penalty);
    return penalty;
  }

  /**
   * Emit score update details for observers/UI listeners.
   * @param {number} levelId
   * @param {string} reason
   * @param {number} delta
   */
  emitScoreChanged(levelId, reason, delta) {
    if (!this.eventBus) return;
    this.eventBus.emit('score:changed', {
      levelId,
      reason,
      delta,
      levelScore: this.getLevelScore(levelId),
      totalScore: this.getTotalScore(),
    });
  }

  /**
   * Get the current score for a specific level.
   * @param {number} levelId
   * @returns {number}
   */
  getLevelScore(levelId) {
    return this.ensureLevelRecord(levelId).score;
  }

  /**
   * Get an immutable snapshot of a specific level's itemized score breakdown.
   * @param {number} levelId
   * @returns {object}
   */
  getLevelBreakdown(levelId) {
    return { ...this.ensureLevelRecord(levelId) };
  }

  /**
   * Get snapshots for all configured levels ordered by level ID.
   * @returns {Array<object>}
   */
  getAllLevelBreakdowns() {
    return [...this.levelScores.values()]
      .sort((a, b) => a.levelId - b.levelId)
      .map((record) => ({ ...record }));
  }

  /**
   * Compute cumulative total score across all three levels.
   * @returns {number}
   */
  getTotalScore() {
    let total = 0;
    for (const record of this.levelScores.values()) {
      total += record.score;
    }
    return total;
  }
}

/**
 * Compute final campaign performance rating based on total score, node survival rate,
 * and remaining core integrity.
 * @param {object} params
 * @param {number} [params.totalScore=0]
 * @param {number} [params.nodeSurvivalRate=1] - Ratio in [0, 1].
 * @param {number} [params.integrityRate=1] - Ratio in [0, 1].
 * @param {number} [params.levelsCompleted=3]
 * @returns {{ rank: 'S' | 'A' | 'B' | 'C', title: string, description: string, tone: string }}
 */
export function calculatePerformanceRating({
  totalScore = 0,
  nodeSurvivalRate = 1,
  integrityRate = 1,
  levelsCompleted = 3,
} = {}) {
  const safeScore = Math.max(0, totalScore);
  const safeSurvival = Math.max(0, Math.min(1, nodeSurvivalRate));
  const safeIntegrity = Math.max(0, Math.min(1, integrityRate));
  const composite =
    safeSurvival * 45 + safeIntegrity * 35 + Math.min(20, (safeScore / 1800) * 20);

  if (levelsCompleted >= 3 && composite >= 88 && safeSurvival >= 0.9 && safeIntegrity >= 0.8) {
    return {
      rank: 'S',
      title: 'ELITE CYBER SENTINEL',
      description: 'Near-zero network losses with decisive threat containment across all sectors.',
      tone: 'gold',
    };
  }

  if (composite >= 72 && safeSurvival >= 0.75) {
    return {
      rank: 'A',
      title: 'PRINCIPAL GUARDIAN',
      description: 'Strong firewall allocation and rapid threat neutralization under heavy pressure.',
      tone: 'cyan',
    };
  }

  if (composite >= 52) {
    return {
      rank: 'B',
      title: 'SYSTEM DEFENDER',
      description: 'Critical infrastructure stabilized despite heavy cyberwarfare attrition.',
      tone: 'green',
    };
  }

  return {
    rank: 'C',
    title: 'PERIMETER SURVIVOR',
    description: 'Root systems held intact; tighten firewall redistribution to boost efficiency.',
    tone: 'amber',
  };
}
