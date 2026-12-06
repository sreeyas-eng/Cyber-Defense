# Cyber Defense

> **Defend the Grid. Allocate Wisely. Contain Every Breach.** — A browser-based cybersecurity defense strategy game built with HTML5 Canvas and modular ES6 JavaScript.

---

## Project Overview

**Cyber Defense** places you in charge of protecting critical network infrastructure against escalating waves of cyberattacks. Threats enter through exposed perimeter ingress nodes and traverse network links toward the protected core.

Your objective across each sector is to deploy, upgrade, and dynamically redistribute a limited budget of **Firewall Units** across interactive network nodes so incoming threats are neutralized or mitigated before breaching critical infrastructure or exhausting the containment timer.

### Core Firewall Allocation Mechanic

- Click any operational node on the tactical Canvas (or use keyboard shortcuts) to inspect its health, defense rating, and state.
- Spend **Firewall Units** to deploy a **Level 1** firewall (`25` units) or upgrade it up to **Level 3** (`+30` units per tier, max `85` units per node).
- Reclaim **100%** of invested units at any time by downgrading or removing firewalls to reinforce active attack lanes as threat paths shift.

---

## Game Features

- **Firewall Resource Allocation & Redistribution:** Deploy up to Level 3 firewalls with expanding interception range, continuous interception beam DPS, and percentage-based attack mitigation (`50%` → `65%` → `80%`), plus full unit refunds when relocating shields.
- **Interactive Network Nodes:** Entry, Relay, Critical Relay, and Core nodes rendered cleanly as circles/hexagons with live health bars, defense badges, and visual states (`healthy`, `protected`, `under_attack`, `damaged`, `destroyed`).
- **Three Cyber Threat Categories:** Distinct **Basic** (orange diamond), **Fast** (crimson dart chevron), and **Heavy** (red armored octagon) threats with independent speed, health, attack strength, and score reward values.
- **Moving Blockers:** Autonomous patrol sentinels (`pingpong` / `loop` waypoints) bounded inside UI-safe playfield coordinates (`76..1204`, `82..632`) that temporarily slow and laterally deflect threats without blocking node selection.
- **Collision Detection & Mitigation:** Radius-based squared-distance checks (`circlesIntersect` / `entitiesCollide`) with duplicate-damage gating, shield threshold piercing (`35%` defense threshold), and interception beam targeting.
- **Scoring & Timer Systems:** Itemized per-level scoring (`ScoreManager`) awarding threat neutralization, node defense mitigation, end-of-level health, clear bonuses, and unused-unit bonuses alongside per-sector countdowns (`GameTimer`).
- **Three Playable Campaign Levels:** Progressive campaign spanning an untimed training network, a dual-ingress blocker sector, and a multi-lane cyberwarfare finale.
- **Win & Lose State Machine:** Strict state transitions (`MENU`, `PLAYING`, `PAUSED`, `LEVEL_COMPLETE`, `GAME_OVER`, `VICTORY`) triggered by wave clearance, core/integrity collapse, critical node loss, or timer expiration.
- **Sequential Level Progression:** Level 1 starts unlocked; completing Level 1 unlocks Level 2, and completing Level 2 unlocks Level 3, preventing players from skipping locked sectors.
- **Saved Progression & Achievements (`localStorage`):** Automatically persists unlocked sectors, per-level best scores, campaign completions, best total score, fastest campaign time, best rank (`S`/`A`/`B`/`C`), and audio preferences across browser refreshes.
- **Audio & Visual Effects:** Procedural Web Audio API sound synthesis (`AudioManager`) with cooldown/voice-cap protection, mute and master volume controls, cached offscreen HiDPI Canvas backgrounds, node selection rings, shield pulses, damage sparks, destruction shockwaves, and blocker deflection arcs.

---

## Level Descriptions

| Level | Name | Difficulty | Nodes | Budget (Start / Max) | Timer | Moving Blockers | Threat Profile & Objective |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Network Training** | Easy | 5 | 125 / 150 | No Limit | None | Learn node selection, firewall allocation, and Basic Threat defense across 2 calm-prep waves (`12` Basic threats) protecting `Core-Vault`. |
| **2** | **Advanced Firewall** | Medium | 8 | 90 / 115 | `01:20` (80s) | 2 (`Sentinel-W`, `Sentinel-E`) | Defend dual ingress lanes against 3 waves (`22` Basic, Fast, and Heavy simultaneous threats) while managing moving obstacles and unit redistribution. |
| **3** | **Cyber Warfare** | Hardest | 11 | 75 / 140 | `01:05` (65s) | 3 (`Gate-Alpha`, `Gate-Beta`, `Aegis-Core`) | Final 4-wave campaign assault (`30` mixed simultaneous threats including a Final Wave) requiring strategic upgrades and protection of critical relays (`Cluster-A`, `Cluster-B`, `Root-Vault`). |

---

## Controls

### Mouse & HUD Controls

| Input | Action |
| :--- | :--- |
| **Left Click (Canvas Node)** | Select or toggle-deselect an active network node |
| **Hover (Canvas Node)** | Preview node state, health, and defense telemetry |
| **+ Allocate / + Upgrade** | Deploy Lv.1 firewall (`25` units) or upgrade (`+30` units, max Lv.3) |
| **- Decrease / - Remove** | Downgrade firewall (`+30` refund) or remove Lv.1 firewall (`+25` refund) |
| **Launch Wave** | Start waves after calm preparation (Level 1) |
| **Pause / Resume** | Suspend or resume simulation updates and timers |
| **Restart** | Retry the current sector (or restart full campaign from Victory) |
| **Audio: On / Muted & Slider** | Toggle mute and adjust master volume (`0%–100%`) |

### Keyboard Controls

| Key(s) | Action |
| :--- | :--- |
| `1` – `9` | Select or toggle a network node by topology index |
| `ArrowRight` / `ArrowDown` | Select next operational node |
| `ArrowLeft` / `ArrowUp` | Select previous operational node |
| `C` / `Backspace` | Clear current node selection |
| `F` / `=` / `NumpadAdd` | Allocate or upgrade firewall on selected node |
| `X` / `Delete` / `-` / `NumpadSubtract` | Downgrade or remove firewall on selected node |
| `Space` / `Enter` | Confirm modal / Launch Wave / Advance or Restart |
| `P` / `Escape` | Pause or resume gameplay |
| `R` | Restart active sector (or restart campaign from Victory) |

---

## Technologies Used

- **HTML5:** Semantic telemetry header, `<canvas>` playfield, accessible ARIA controls, and modal overlay container.
- **CSS3:** Cyber-grid aesthetic, responsive `16:9` layout (`aspect-ratio`, CSS Grid, `100dvh` viewport fitting, desktop & laptop breakpoints), and state animations.
- **JavaScript (ES6 Modules):** Decoupled architecture without external frameworks, bundlers, or runtime dependencies.
- **HTML5 Canvas 2D API:** Offscreen cached static background layers, HiDPI resolution scaling (`devicePixelRatio` clamped `1×–2×`), and logical `1280×720` coordinate mapping.
- **Web Storage API (`localStorage`):** Persistent progression, best scores, rank records, and audio settings with graceful fallback.
- **`requestAnimationFrame`:** Clamped delta-time (`dt <= 0.1s`) simulation loop with duplicate-loop prevention and visibility handling.
- **Web Audio API:** Procedural sound synthesis with gesture-unlock handling and voice limits.

---

## Project Structure

```text
Cyber Defense/
├── index.html          # Main application shell, HUD telemetry bar, 16:9 Canvas container, and footer controls
├── css/
│   └── style.css       # Cybersecurity theme, overlays, animations, and responsive desktop/laptop styling
├── js/
│   ├── main.js         # Entry point initializing a single managed Game instance
│   ├── game.js         # Core Game loop, HiDPI resize handler, subsystem coordinator, and state orchestration
│   ├── state.js        # GAME_STATES enum, VALID_TRANSITIONS table, and GameStateManager
│   ├── events.js       # EventBus pub/sub dispatcher and InputEventManager (Canvas pointer + keyboard mapping)
│   ├── renderer.js     # Offscreen background cache, Canvas grid, glow, node rendering, and banner helpers
│   ├── player.js       # Firewall resource budget, refunds, defended count, score sync, and core integrity
│   ├── network.js      # NetworkNode state machine, topology loader, BFS pathfinding, and link rendering
│   ├── firewall.js     # Firewall units, DPS interception beams, damage mitigation formula, and manager
│   ├── enemies.js      # Pooled CyberThreat entities, BASIC/FAST/HEAVY presets, wave spawner, and bursts
│   ├── blockers.js     # MovingBlocker corridor patrols, safe bounds clamping, and deflection effects
│   ├── levels.js       # Three campaign level configs (LEVELS) and localStorage-backed LevelManager
│   ├── scoring.js      # Event-deduplicated ScoreManager, penalties/bonuses, and S/A/B/C rating logic
│   ├── timer.js        # Delta-time GameTimer tracking total run elapsed time and level countdowns
│   ├── audio.js        # Procedural Web Audio synthesizer, cooldown limiter, and preference persistence
│   ├── ui.js           # DOM HUD metrics, allocation feedback, control states, and overlay rendering
│   └── utils.js        # Color palette constants, clamp/lerp/distance helpers, collision math, and ID generator
└── README.md           # Project documentation
```

---

## Installation and Setup

### Prerequisites

- A modern desktop or laptop browser supporting ES6 modules, HTML5 Canvas, `localStorage`, and Web Audio API (Chrome, Edge, Firefox, or Safari).
- Any local static HTTP server (such as **Python 3** or **Node.js**), since browsers restrict ES6 module imports (`<script type="module">`) over `file://` URLs.

### Setup & Local Run Commands

1. Clone or download the project directory:

   ```bash
   git clone <repository-url>
   cd "Cyber Defense"
   ```

2. Start a local static web server from the project root using **one** of the following options:

   ```bash
   # Option 1: Python 3 built-in HTTP server
   python -m http.server 8080
   ```

   ```bash
   # Option 2: Node.js static server
   npx serve . -l 8080
   ```

3. Open the game in your browser:

   ```text
   http://localhost:8080
   ```

*(These commands are for manual local execution and were not run during static inspection.)*

---

## How to Play

1. **Start a Game:** Open the Level Selection menu and click **Start Level 1** (or select any unlocked sector card). Read the briefing and click **Start Level**.
2. **Select Network Nodes:** Click any operational node on the map (or press `1`–`9` / `←` / `→`) to view its health, defense value, and firewall status.
3. **Allocate Firewall Resources:** Click **+ Allocate (25)** (or press `F` / `+`) to shield choke points and critical relays. Upgrade priority shields up to Lv.3, or click **- Decrease** (`X` / `-`) to reclaim units (`100%` refund) and fortify another lane.
4. **Defend Against Attacks:** In Level 1, press **Launch Wave** (`Space`) once ready; Levels 2 and 3 begin waves automatically under active countdowns. Shields mitigate impact damage and fire interception beams that destroy incoming threats and recover `+5` units per neutralization.
5. **Complete All Three Levels:** Clear every wave in Level 1 to unlock Level 2, click **Continue**, clear Level 2 to unlock Level 3, and survive the Final Wave in Level 3 to reach the **Final Victory** summary screen.

---

## Game Rules

### Winning & Losing Conditions

- **Win a Level:** Clear all configured threat waves (and active destruction bursts) while keeping at least one critical node operational. Completing Level 3 completes the campaign (`VICTORY`).
- **Lose a Level (`GAME_OVER`):**
  - Core integrity reaches `0%`.
  - All critical network nodes (`Core-Vault` in Levels 1–2; `Cluster-A`, `Cluster-B`, and `Root-Vault` in Level 3) are destroyed.
  - The containment countdown expires (`00:00`) in Level 2 (`80s`) or Level 3 (`65s`).

### Resource Management

- Firewall units are capped per level (`150` in Level 1, `115` in Level 2, `140` in Level 3).
- Downgrading (`+30`) or removing (`+25`) a firewall refunds `100%` of invested units (clamped to the sector cap).
- Neutralizing a threat restores `+5` firewall units (clamped to `maxResources`).
- Losing a defended node forfeits its invested firewall allocation without refund; losing non-core critical nodes in Level 3 also deals `-30%` Core Integrity damage.

### Scoring System

| Event | Score Impact |
| :--- | :--- |
| Protected non-core node defends attack | `+(10 + 0.5 × blockedDamage)` |
| Threat neutralized before hitting target | `+15` (Basic), `+20` (Fast), `+40` (Heavy) |
| Level completion base bonus | `+150 × levelId` |
| Surviving relay/core health bonus | Up to `+25` per node (`×1.5` for critical nodes) |
| Unused firewall resources at clear | `+2` per unused unit |
| Unmitigated hit on non-core node | `-8` |
| Core breach | `-25` |
| Destroyed relay / critical relay / core | `-60` / `-90` / `-100` |

Final campaign performance ranks (`S`, `A`, `B`, `C`) combine node survival rate (`45%`), average integrity (`35%`), and total campaign score (`20%`).

---

## Testing

### Testing Performed

- **Comprehensive Static Code Review:** Inspected [index.html](index.html), [css/style.css](css/style.css), and all 16 ES modules under `js/` for syntax, module imports/exports, state transitions, input mapping, pooling/cleanup, `localStorage` persistence, and responsive layout alignment.
- **Not Executed at Runtime:** No terminal commands, local servers, or automated browser test suites were run in this environment; all functional verification requires manual browser testing.

### Manual Testing Checklist

1. Serve the project locally over HTTP (`http://localhost:8080`) with Browser DevTools Console open.
2. Verify Level 1 starts unlocked while Levels 2 and 3 are locked and cannot be skipped.
3. Play and win Level 1; verify **SECTOR SECURED**, **Continue**, and Level 2 unlock persistence across browser refresh.
4. Play Level 2 (`80s` timer, 2 blockers, Fast/Heavy waves), verify **Pause**/`P` and **Restart**, then complete Level 2 to unlock Level 3.
5. Play Level 3 (`65s` timer, 3 blockers, critical relays, Final Wave), test a **Game Over** path (`Restart`), then win Level 3 to verify the **Victory** dashboard, rank (`S`/`A`/`B`/`C`), **Play Again**, and preserved best scores after refresh.
6. Test mute/volume persistence, window resizing across laptop/desktop widths, and click alignment on resized canvases.

### Known Limitations

- Requires an HTTP server (`localhost`) rather than opening `index.html` over `file://` due to ES6 module CORS restrictions.
- Web Audio sound effects require an initial pointer/keyboard user gesture (handled automatically via `AudioManager`) and do not include bundled external `.mp3`/`.wav` music files by default.
- Designed primarily for desktop and laptop viewports (`1280×720` and larger, plus responsive tablet sizing down to narrow windows) rather than small portrait mobile screens.

---

## Future Improvements

- Bundle optional licensed background music and custom SFX files for `AudioManager`.
- Add automated unit and Playwright/end-to-end browser test coverage for wave balancing and progression flows.
- Add wave-preview lane indicators and detailed threat-type tooltips on the preparation HUD.
- Expand optional bonus sectors or an endless survival mode unlocked after clearing the three-level campaign.
