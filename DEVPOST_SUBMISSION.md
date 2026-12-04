# Devpost Submission — VaultRush Arena

## Project Name
**VaultRush Arena**

## Tagline
60-Second Booth Tactical Showdown: Deterministic `7×5` Signal-Hijack & Beacon-Control Duel with an Adaptive AI Opponent and Post-Match Esports Micro-Coach.

## Track / Category
- **Primary Category:** Category 3 — Live Event Mini-Game (Cloud9 × JetBrains: Sky's The Limit Hackathon 2026)
- **Bonus Track:** JetBrains AI Bonus (`$1,000`) — Built with `.junie/guidelines.md` engineering contracts and `.idea/` JetBrains WebStorm/IntelliJ run configurations.

## Links
- **Live Playable Mini-Game (GitHub Pages):** https://cocvn157.github.io/vaultrush-arena/
- **GitHub Repository:** https://github.com/cocvn157/vaultrush-arena
- **HD Gameplay Demo Video (1280×720 30fps):** https://cdn.jsdelivr.net/gh/cocvn157/vaultrush-arena@media/vaultrush-arena-demo.mp4

---

## Inspiration
Live esports booths and arena watch-parties have a classic engagement problem: between tournament maps, fans want a fast, competitive 60-second challenge that captures the mind-games of pro strategy without requiring a 20-minute tutorial or a backend server. **VaultRush Arena** distills high-level esports reads—priority interrupts, flank rotations, destructible sightlines, and late-game objective multipliers—into an instant, zero-latency `7×5` simultaneous-turn duel that anyone at a Cloud9 booth can play in 60 seconds and immediately understand.

## What It Does
- **Command a 2-Unit Strike Pair (`Striker` + `Disruptor`):** Every turn, plan simultaneous actions across 3 crisp kinetic verbs:
  - `Dash` (`[1]`): 2-tile BFS repositioning around destructible `2 HP` cover blocks.
  - `EMP Pulse` (`[2]`): Priority-1 orthogonal line stun (`range 3` for Striker, `range 4` for Disruptor) that cancels enemy dashes/locks, strips enemy beacon fortification, and cracks cover.
  - `Beacon Lock` (`[3]`): Captures and fortifies `North`, `Core`, or `South` Relay Beacons (`+20 pts/turn`, with **Core paying `2×` (`+40 pts/turn`) during Final Surge turns `9–12`**).
- **Adaptive Tactical AI Opponent with Live Counter-Readout:** Instead of static scripted bots, VaultRush Arena profiles player telemetry deterministically each turn (`Aggressive Core Rush`, `Flank EMP Trap`, `Double-Lock Split`, or `Balanced Opening`), dynamically shifts numerical AI strategy weights (`Core control`, `EMP disrupt`, `Flank counter`, `Cover shield`), and displays live counter-strategy readouts right on the broadcast desk.
- **Post-Match Esports Micro-Coach & Turn-by-Turn Replay Scrubber:** Every completed 12-turn duel generates a 3-bullet coaching breakdown (`Tempo & Surge`, `EMP & Sightlines`, `Counter-Adaptation`), identifies the pivotal score-swing turn, lets fans scrub turns `0..12` directly on the SVG arena grid, and exports a deterministic Markdown/JSON dossier (`vaultrush.dossier.v1`) sealed with an `FNV-1a` replay digest.
- **3 Kiosk-Ready Modes:** `Booth AI`, `Daily Seed` (`C9-BOOTH-DAY1`, `C9-ARENA-FINALS`, `C9-JETBRAINS-OPEN`), and `2P Hotseat` for head-to-head booth duels.

## How We Built It
- **Pure Deterministic Engine (`src/engine/`):** Written in strict TypeScript with zero DOM dependencies, zero `Math.random()`, and zero `Date.now()`. Board generation, AI tie-breaking, and turn digests rely strictly on `fnv1a32` and `mulberry32`, guaranteeing bit-identical replay verification across every browser.
- **Broadcast Arena Obsidian UI (`src/components/`):** React 19, Vite 7, Tailwind CSS v4, bundled `IBM Plex Sans` & `IBM Plex Mono` (`tabular-nums`), `lucide-react` uniform iconography, and a custom interactive `7×5` SVG Tactical Relay Grid engineered to fit cleanly at `1280×720` booth displays and `390×844` mobile screens with zero horizontal overflow.
- **JetBrains AI & Junie Workflow:** Defined explicit engine invariants, priority phase rules, and verification checklists in `.junie/guidelines.md` alongside shared `.idea/` JetBrains project modules and run configurations (`Dev Server`, `Vitest Suite`, `Typecheck`).

## Verification & Quality
- **72/72 Vitest Unit & Invariant Tests Passing** (`npx vitest run`): Covers seeded mirror symmetry, BFS cover pathing, simultaneous priority (`EMP` -> `Dash` -> `Lock`), head-on collision bounce-back, destructible cover shattering, Final Surge `2× Core` scoring, measurable Adaptive AI weight & move shifts, 12-turn match completion, 2P hotseat mode, and bit-identical FNV-1a replay reconstruction.
- **Zero TypeScript Errors** (`npx tsc --noEmit`).
- **Playwright Chrome QA (`1280×720` & `390×844`):** `0` console errors, `0` page errors, `0` horizontal overflow.

## Challenges We Ran Into
1. **Simultaneous Movement Collision Chains:** Preventing units from ever sharing a tile or phasing through head-on swaps required an iterative fixed-point collision resolver in Phase 2 (`turnResolver.ts`) that resolves swaps and multi-unit destination conflicts cleanly while preserving pure immutability.
2. **SVG Pointer Interception on Contested Tiles:** During interactive Playwright testing, enemy units standing on the Core beacon intercepted direct tile clicks. Setting `pointerEvents: "none"` on non-selectable rival tokens let players click straight through enemy units to target their tile for dashes or EMP direction lines.
3. **Zero-Scroll `1280×720` Broadcast Fit:** Balancing the `7×5` tactical board, Replay Scrubber, Command Deck, and live Adaptive AI weight meters inside a single `1280×720` kiosk viewport required disciplined 4px-grid vertical tuning and SVG aspect calibration.

## What's Next
- Add booth kiosk QR-code share cards linking directly to seeded `Daily Seed` challenges via URL hash parameters.
- Support optional 3-turn sudden-death overtime tie-breakers when booth finals end in a draw.
