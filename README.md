# Cyber Defense

A 2D browser-based strategy game where you allocate firewall resources to defend network nodes against incoming cyberattacks.

## Technology Stack

- **HTML5 Canvas** for 2D rendering
- **CSS3** for layout and HUD styling
- **Vanilla JavaScript (ES6 Modules)** with zero external frameworks, backends, or databases

## Project Structure

```text
Cyber Defense/
├── index.html          # Main entry HTML page with game container and canvas
├── css/
│   └── style.css       # Core styles and responsive 16:9 canvas layout
├── js/
│   ├── main.js         # Application bootstrap & centralized initGame()
│   ├── game.js         # Core Game loop and subsystem coordinator
│   ├── renderer.js     # Reusable Canvas grid, circuit, glow, and HUD drawings
│   ├── state.js        # Centralized GameStateManager & GAME_STATES
│   ├── events.js       # Decoupled EventBus & centralized InputEventManager
│   ├── player.js       # Firewall resource budget, score, and integrity state
│   ├── network.js      # Reusable NetworkNode structure and topology renderer
│   ├── firewall.js     # Firewall units and allocation manager
│   ├── enemies.js      # Reusable CyberThreat structure and EnemyManager
│   ├── levels.js       # Three-level configuration and LevelManager
│   ├── ui.js           # HUD and state overlay synchronization
│   └── utils.js        # Shared math helpers, ID generator, and color constants
├── assets/
│   ├── images/         # Sprites, icons, and visual assets
│   └── sounds/         # Sound effects and audio assets
└── README.md
```

## Running Locally

Because the project uses native ES6 modules (`<script type="module">`), browsers require serving the files over HTTP rather than opening `index.html` directly via `file://`.

Start any local static server from the project root:

```bash
# Using Python 3
python -m http.server 8080

# Or using Node.js
npx serve .
```

Then open `http://localhost:8080` in your browser.
