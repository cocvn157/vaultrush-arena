# VaultRush Arena — JetBrains AI (Junie) Engineering Guidelines

This specification defines the deterministic simultaneous-turn grid combat physics, beacon-control scoring, Adaptive Tactical AI pattern profiler, replay digest guarantees, and Broadcast Arena Obsidian UI craft standards for **VaultRush Arena** (Cloud9 x JetBrains: Sky's The Limit 2026 — Category 3: Live Event Mini-Game).

## 1. Architecture Boundaries
- `src/engine/` — Pure, runtime-agnostic TypeScript arena simulation and Adaptive AI (`types.ts`, `prng.ts`, `boardFactory.ts`, `rules.ts`, `aiProfiler.ts`, `turnResolver.ts`, `coachEngine.ts`, `index.ts`).
  - Zero DOM APIs, zero `window`, zero network I/O, zero `Math.random()`, zero `Date.now()` anywhere in `src/engine/`.
  - Identical inputs (`seed`, `mode`, sequence of `TurnOrders`) must yield bit-identical final scores, unit positions, AI weights, and `replayDigestHex` (`fnv1a32`).
- `src/components/` — React 19 + Vite + Tailwind CSS v4 + precision interactive `7x5` SVG Tactical Arena Board (`ArenaBoard.tsx`), Broadcast Header (`HeaderBar.tsx`), Scoreboard & 60s Booth Clock (`ScoreboardStrip.tsx`), Strike Pair Command Deck (`CommandDeck.tsx`), Live Adaptive AI Telemetry Panel (`AiTelemetryPanel.tsx`), and Post-Match Replay Scrubber & Esports Micro-Coach (`PostMatchCoachPanel.tsx`).
- `src/utils/sound.ts` — Optional Web Audio tactile synthesizer cues with safe no-op fallback and user mute control.
- `.idea/` — Shared JetBrains WebStorm / IntelliJ IDEA module definition (`vaultrush-arena.iml`, `modules.xml`, `vcs.xml`) and executable run configurations (`Dev Server`, `Vitest Suite`, `Typecheck`).

## 2. Deterministic Arena & Combat Invariants (Must Never Break)
1. **Arena Topology (`7x5` Grid):**
   - Columns `0..6` (`A..G`), rows `0..4` (`1..5`).
   - Three fixed Relay Beacons along column `3`: `North` (`3,0`), `Core` (`3,2`), `South` (`3,4`).
   - Symmetric Strike Pair spawn points: Blue (`Striker B1` at `0,1`, `Disruptor B2` at `0,3`), Red (`Striker R1` at `6,1`, `Disruptor R2` at `6,3`).
   - Destructible cover blocks (`hp = 2`) are generated strictly symmetrically across column `3` via `mulberry32(fnv1a32(seed))` and never occupy spawn tiles or beacon tiles.
2. **Simultaneous Turn Resolution Priority (Strict Order):**
   Every turn executes in four non-negotiable ordered phases:
   1. **Phase 1 — `EMP Pulse` (Priority 1):** Orthogonal line beam (`range = 3` for Striker, `range = 4` for Disruptor). Stops on the first intact cover tile (`cover.hp -= 1`, shatters at `0`). Any enemy unit along the clear beam is marked stunned for the turn (`+5` tactical disruption pts), canceling both their `Dash` and `Beacon Lock`. Enemy beacons on the beam lose fortification (or flip to neutral if unfortified and occupied by a stunned enemy).
   2. **Phase 2 — `Dash` (Priority 2):** Non-stunned units move up to `2` orthogonal steps (BFS around intact cover). Simultaneous head-on collisions, same-tile contests, and swaps resolve cleanly via deterministic bounce-back so no two units ever share a tile or enter intact cover.
   3. **Phase 3 — `Beacon Lock` (Priority 3):** Non-stunned units at Manhattan distance `<= 1` from a target beacon apply lock strength (`Striker = 2`, `Disruptor = 1`). Higher team power captures and fortifies (`+10` capture bonus when flipping ownership); equal positive power contests the beacon and strips fortification.
   4. **Phase 4 — Beacon Scoring & Final Surge (`Turns 9..12`):** Owned beacons award `+20 pts/turn`. During Final Surge (`turn >= 9`, turns `9..12`), `Core` awards `2x` (`+40 pts/turn`).
3. **Adaptive Tactical AI Contract (`aiProfiler.ts`):**
   - Deterministically profiles the human player's live action telemetry into `balanced`, `core-rush` (`Aggressive Core Rush`), `flank-emp` (`Flank EMP Trap`), or `double-lock` (`Double-Lock Split`).
   - Strategy weights (`coreControl`, `empDisrupt`, `flankCounter`, `beaconLock`) must measurably shift when player tendencies diverge, updating both the live **AI Counter-Readout** and chosen Red Strike Pair orders.
4. **Replay & Share Dossier Contract (`coachEngine.ts`):**
   - `replayMatchFromOrders()` must reproduce the exact end-of-match scores and `replayDigestHex`.
   - `buildJsonDossier()` emits schema `vaultrush.dossier.v1` with `3` telemetry-grounded coaching bullets, pivotal turn attribution, and full turn replay log.

## 3. UI Craft Standards (Broadcast Arena Obsidian — Unslop)
- Palette: `#0D131D` Broadcast Obsidian canvas, `#141D2B` console surface, `#1C2738` elevated control surface, Cloud9 Sky `#38BDF8`, Rival Coral `#F43F5E`, Beacon Gold `#F59E0B`, EMP Teal `#14B8A6`.
- Typography: Bundled `IBM Plex Sans` + `IBM Plex Mono` with `tabular-nums`, weights 400–600, sentence case labels throughout (zero uppercase tracked pills, zero emojis, zero purple gradients/glows, zero looping pulse animations).
- Icons: `lucide-react` at uniform 16px (`strokeWidth={1.5}`).
- Signature detail: Crisp tactile keycaps (`1`, `2`, `3`, `Space`, `R`).

## 4. Mandatory Verification Commands
Before any commit or release:
1. `npx.cmd vitest run` — Must pass all 55+ deterministic engine, AI adaptation, collision, scoring, and replay tests.
2. `npx.cmd tsc --noEmit` — Must exit `0` with zero TypeScript errors.
3. `npm.cmd run build` — Must build `dist/` cleanly with zero warnings or errors.
