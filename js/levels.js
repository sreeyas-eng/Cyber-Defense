/**
 * Static sector/level definitions for Cyber Defense.
 */
export const LEVELS = [
  {
    id: 1,
    name: 'Perimeter Gateway',
    startingResources: 100,
    topology: {
      nodes: [
        { id: 'entry-1', x: 180, y: 360, type: 'entry' },
        { id: 'relay-1', x: 520, y: 240, type: 'relay' },
        { id: 'relay-2', x: 520, y: 480, type: 'relay' },
        { id: 'relay-3', x: 840, y: 360, type: 'relay' },
        { id: 'core-1', x: 1100, y: 360, type: 'core' },
      ],
      links: [
        ['entry-1', 'relay-1'],
        ['entry-1', 'relay-2'],
        ['relay-1', 'relay-3'],
        ['relay-2', 'relay-3'],
        ['relay-3', 'core-1'],
      ],
    },
    waves: [],
  },
];

/**
 * Manages level progression and provides active sector configurations.
 */
export class LevelManager {
  constructor(levels = LEVELS) {
    this.levels = levels;
    this.currentIndex = 0;
  }

  /**
   * Retrieve the currently active level definition.
   * @returns {object}
   */
  getCurrentLevel() {
    return this.levels[this.currentIndex];
  }

  /**
   * Switch to a specific level index if valid.
   * @param {number} index
   * @returns {object | null}
   */
  loadLevel(index) {
    if (index < 0 || index >= this.levels.length) {
      return null;
    }
    this.currentIndex = index;
    return this.getCurrentLevel();
  }
}
