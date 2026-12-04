# VaultRush Arena

**60-Second Booth Showdown: Deterministic Turn-Based Signal-Hijack & Beacon-Control Tactical Duel (`7×5` Arena Grid, 100% Original IP)**

Built for **Cloud9 × JetBrains: Sky's The Limit Hackathon 2026** — **Category 3: Live Event Mini-Game** + **$1,000 JetBrains AI Bonus** (`.junie/guidelines.md` + `.idea/` project & run configurations).

- **Live Playable Arena:** https://cocvn157.github.io/vaultrush-arena/
- **HD Gameplay Demo (1280×720 30fps):** https://cdn.jsdelivr.net/gh/cocvn157/vaultrush-arena@media/vaultrush-arena-demo.mp4
- **Repository:** https://github.com/cocvn157/vaultrush-arena

![VaultRush Arena — Live Final Surge Showdown](demo/screenshot.png)

---

## What It Is

**VaultRush Arena** is a zero-backend, kiosk-ready 60-second booth mini-game designed for Cloud9 live events and esports fans between tournament matches. Players command a 2-unit **Strike Pair** (`Striker` + `Disruptor`) against an **Adaptive Tactical AI Opponent** (or head-to-head in **2P Hotseat**) across **12 simultaneous tactical turns** on a `7×5` broadcast relay grid.

### 100% Original Tactical Loop
- **Asymmetric 2-Unit Strike Pair:**
  - **Striker (`B1` / `R1`):** Lock Power `2` (captures & fortifies relays in one move), EMP Range `3`, Dash Range `2`.
  - **Disruptor (`B2` / `R2`):** Extended EMP Range `4` (cross-lane stun & cover breaker), Lock Power `1`, Dash Range `2`.
- **3 Kinetic Actions with Strict Simultaneous Resolution Priority:**
  1. **`EMP Pulse` (Priority 1, `[2]`):** Orthogonal directional beam that stuns enemy units before they can move or capture (`+5` disruption points), strips enemy beacon fortification, and cracks destructible `2 HP` cover blocks (shattering them on the second hit).
  2. **`Dash` (Priority 2, `[1]`):** 2-tile BFS repositioning around intact cover blocks with deterministic bounce-back collision resolution (no two units ever occupy the same tile or clip through cover).
  3. **`Beacon Lock` (Priority 3, `[3]`):** Captures or fortifies an adjacent Relay Beacon (`North`, `Core`, or `South`) for `+10` capture bonus and `+20 pts/turn` hold income. Equal opposing power contests the relay and clears fortification.
- **Final Surge (`Turns 9–12`):** Holding the central **Core** relay pays **`2×` (`+40 pts/turn`)**, creating high-stakes late-match swings on the booth stage.
- **Deterministic Adaptive AI Opponent & Live Counter-Readout:**
  - Powered by pure deterministic `FNV-1a` (`fnv1a32`) + `Mulberry32` PRNG (zero `Math.random()`, zero `Date.now()` in `src/engine/`).
  - Continuously classifies the human player's live tendency (`Balanced Opening`, `Aggressive Core Rush`, `Flank EMP Trap`, `Double-Lock Split`), shifts numerical strategy weights (`Core control`, `EMP disrupt`, `Flank counter`, `Cover shield`), and displays a live broadcast **AI Counter-Readout** (e.g., *"AI adapted: pre-shielding Core against Turn-5 EMP rush"*).
- **Post-Match Esports Micro-Coach & Replay Scrubber:**
  - Generates a grounded **3-bullet Post-Match Esports Coaching Breakdown** (`Tempo & Surge`, `EMP & Sightlines`, `Counter-Adaptation`), Coach Grade (`S/A/B/C`), pivotal turn jump button, interactive **Turn `0..12` Replay Scrubber**, and exportable Markdown summary / deterministic JSON dossier (`vaultrush.dossier.v1`) sealed with an FNV-1a replay digest.

---

## Controls & Modes

| Shortcut / Control | Action |
|---|---|
| Click Unit (`B1`/`B2`) | Select active Strike Pair unit |
| `1` + click highlighted tile | Stage **Dash** (2-tile BFS) |
| `2` + click orthogonal tile or `N/E/S/W` | Stage **EMP Pulse** (Priority 1) |
| `3` + click adjacent relay or `Lock` button | Stage **Beacon Lock** (Priority 3) |
| `Space` | Commit simultaneous turn |
| `R` | Reset match cleanly |

**Match Modes:**
- **Booth AI:** Fast 60-second kiosk duel against the Adaptive Tactical AI.
- **Daily Seed:** Deterministic shared tournament maps (`C9-BOOTH-DAY1`, `C9-ARENA-FINALS`, `C9-JETBRAINS-OPEN`) with mirrored cover geometry for fair booth leaderboards.
- **2P Hotseat:** Pass-and-play staged orders for two fans at the same booth kiosk.

---

## JetBrains AI (Junie) & IDE Integration

- [`.junie/guidelines.md`](.junie/guidelines.md) — Explicit architectural boundaries, simultaneous turn priority contracts, deterministic PRNG/digest invariants, Adaptive AI profiling specs, and verification checklists for JetBrains Junie.
- [`.idea/`](.idea/) — Shared JetBrains WebStorm / IntelliJ IDEA module configuration (`vaultrush-arena.iml`, `modules.xml`, `vcs.xml`) and executable run configurations (`Dev Server`, `Vitest Suite`, `Typecheck`).

---

## Architecture

```text
src/
  engine/               # 100% pure TypeScript simulation (zero DOM, zero Math.random/Date.now)
    types.ts            # Arena constants, unit/beacon/cover/order/telemetry/dossier contracts
    prng.ts             # Pure fnv1a32, fnv1a32Hex, mulberry32, and daily booth seed presets
    boardFactory.ts     # Deterministic mirrored 7x5 cover placement & initial snapshot builder
    rules.ts            # BFS Dash reachability, EMP line-of-sight traces, lock range & auto-plan
    aiProfiler.ts       # Deterministic player archetype classifier, weight shifter & Red AI planner
    turnResolver.ts     # Strict 4-phase simultaneous turn resolver (EMP -> Dash -> Lock -> Score)
    coachEngine.ts      # 3-bullet Esports Micro-Coach, deterministic replay verifier & dossier export
  components/           # React 19 + Tailwind CSS v4 Broadcast Arena Obsidian UI
    HeaderBar.tsx       # Mode switcher, seed selector, audio toggle, Reset [R]
    ScoreboardStrip.tsx # Scores, relay counters, Turn X/12, 60s booth clock, Final Surge indicator
    ArenaBoard.tsx      # Interactive 7x5 SVG tactical grid + animated EMP beams + Replay Scrubber
    CommandDeck.tsx     # Strike Pair unit cards, [1]/[2]/[3] kinetic actions, Commit [Space]
    AiTelemetryPanel.tsx# Live Adaptive AI counter-readout, weight bars & turn resolution log
    PostMatchCoachPanel.tsx # 3-bullet micro-coach, pivotal turn jump, Markdown/JSON export
  utils/
    sound.ts            # Crisp Web Audio API tactile cue synthesizer with safe mute fallback
  __tests__/            # 72 deterministic Vitest tests across 3 test suites
```

---

## Local Development & Verification

```bash
npm install
npm run dev          # Start local Vite dev server
npx vitest run       # Run all 72 deterministic engine & replay tests
npx tsc --noEmit     # Strict TypeScript verification (0 errors)
npm run build        # Build production static bundle into dist/
```

### Verified Quality Gates
- **Unit & Invariant Tests:** `72 / 72` passing (`vitest run`).
- **Type Safety:** `tsc --noEmit` exits `0`.
- **Browser QA (Playwright Chrome):** `0` console errors, `0` page errors, `0` horizontal overflow at desktop (`1280×720`) and mobile (`390×844`).

---

## License

MIT License — see [LICENSE](LICENSE).
