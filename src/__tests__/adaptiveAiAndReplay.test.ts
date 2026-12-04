import { describe, expect, it } from "vitest";
import {
  MAX_TURNS,
  buildJsonDossier,
  buildMarkdownSummary,
  buildMatchSummary,
  chooseAdaptiveAiOrders,
  classifyPlayerTelemetry,
  commitHumanTurn,
  createInitialTelemetry,
  createMatch,
  createSuggestedTeamOrders,
  replayMatchFromOrders,
  resolveTurn,
  type MatchState,
  type PlayerTelemetry,
  type TurnOrders,
} from "../engine";

describe("Adaptive Tactical AI Pattern Profiling & Counter-Shift Proof", () => {
  it("starts in balanced calibration on Turn 1 before telemetry arrives", () => {
    const readout = classifyPlayerTelemetry(createInitialTelemetry(), 1);
    expect(readout.archetype).toBe("balanced");
    expect(readout.archetypeLabel).toBe("Balanced Opening");
    expect(readout.weights.coreControl).toBe(30);
  });

  it("classifies Aggressive Core Rush and elevates coreControl weight sharply", () => {
    const coreTelemetry: PlayerTelemetry = {
      ...createInitialTelemetry(),
      turnsObserved: 3,
      corePushCount: 4,
      coreHoldTurns: 2,
      empFireCount: 1,
    };
    const readout = classifyPlayerTelemetry(coreTelemetry, 4);
    expect(readout.archetype).toBe("core-rush");
    expect(readout.archetypeLabel).toBe("Aggressive Core Rush");
    expect(readout.weights.coreControl).toBeGreaterThanOrEqual(48);
    expect(readout.headline).toContain("Core");
  });

  it("classifies Flank EMP Trap and elevates empDisrupt + coverUse weights", () => {
    const empTelemetry: PlayerTelemetry = {
      ...createInitialTelemetry(),
      turnsObserved: 3,
      empFireCount: 4,
      empStunCount: 2,
      flankMoveCount: 3,
    };
    const readout = classifyPlayerTelemetry(empTelemetry, 4);
    expect(readout.archetype).toBe("flank-emp");
    expect(readout.archetypeLabel).toBe("Flank EMP Trap");
    expect(readout.weights.empDisrupt).toBeGreaterThanOrEqual(45);
    expect(readout.weights.coverUse).toBeGreaterThanOrEqual(35);
    expect(readout.headline).toContain("EMP");
  });

  it("classifies Double-Lock Split and elevates flankCounter + beaconLock weights", () => {
    const splitTelemetry: PlayerTelemetry = {
      ...createInitialTelemetry(),
      turnsObserved: 4,
      doubleLockTurns: 2,
      flankHoldTurns: 4,
      lockActionCount: 5,
    };
    const readout = classifyPlayerTelemetry(splitTelemetry, 5);
    expect(readout.archetype).toBe("double-lock");
    expect(readout.archetypeLabel).toBe("Double-Lock Split");
    expect(readout.weights.flankCounter).toBeGreaterThanOrEqual(44);
    expect(readout.weights.beaconLock).toBeGreaterThanOrEqual(34);
    expect(readout.headline).toContain("North-South split");
  });

  it("lifts coreControl weight further during Final Surge (Turns 9..12)", () => {
    const telemetry: PlayerTelemetry = {
      ...createInitialTelemetry(),
      turnsObserved: 6,
      corePushCount: 4,
      coreHoldTurns: 3,
    };
    const preSurge = classifyPlayerTelemetry(telemetry, 8);
    const inSurge = classifyPlayerTelemetry(telemetry, 9);
    expect(inSurge.weights.coreControl).toBeGreaterThan(
      preSurge.weights.coreControl
    );
  });

  it("measurably changes Red AI chosen orders on the exact same board when AI profile shifts", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "booth-ai" });
    // Position Red Strike Pair mid-board where Core vs North/South flank choice is open
    const midBoard: MatchState = {
      ...base,
      turn: 4,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 1, row: 2 } },
        B2: { ...base.units.B2, pos: { col: 1, row: 4 } },
        R1: { ...base.units.R1, pos: { col: 5, row: 1 } },
        R2: { ...base.units.R2, pos: { col: 5, row: 3 } },
      },
    };

    const coreRushState: MatchState = {
      ...midBoard,
      aiReadout: classifyPlayerTelemetry(
        { ...createInitialTelemetry(), turnsObserved: 3, corePushCount: 5, coreHoldTurns: 2 },
        4
      ),
    };

    const doubleLockState: MatchState = {
      ...midBoard,
      aiReadout: classifyPlayerTelemetry(
        {
          ...createInitialTelemetry(),
          turnsObserved: 3,
          doubleLockTurns: 2,
          flankHoldTurns: 4,
          lockActionCount: 5,
        },
        4
      ),
    };

    const coreOrders = chooseAdaptiveAiOrders(coreRushState);
    const splitOrders = chooseAdaptiveAiOrders(doubleLockState);

    // Core rush defense must pull Red Striker toward Core (row 2), whereas Double-Lock split pulls Red Striker North (row 0)
    expect(coreOrders.striker.action).toBe("dash");
    expect(splitOrders.striker.action).toBe("dash");
    if (coreOrders.striker.action === "dash" && splitOrders.striker.action === "dash") {
      expect(coreOrders.striker.target.row).not.toBe(splitOrders.striker.target.row);
      expect(splitOrders.striker.target.row).toBeLessThan(coreOrders.striker.target.row);
    }
  });

  it("AI orders are 100% deterministic for identical state and never collide teammates onto same tile", () => {
    const state = createMatch({ seedLabel: "C9-ARENA-FINALS", mode: "booth-ai" });
    const first = chooseAdaptiveAiOrders(state);
    const second = chooseAdaptiveAiOrders(state);
    expect(first).toEqual(second);
    if (first.striker.action === "dash" && first.disruptor.action === "dash") {
      expect(first.striker.target).not.toEqual(first.disruptor.target);
    }
  });

  it("adapts live during real turns when Blue repeatedly rushes Core", () => {
    let state = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "booth-ai" });
    // Turn 1: B1 dashes toward Core (2,2), B2 dashes toward Core (1,2)
    state = commitHumanTurn(state, {
      striker: { unitId: "B1", action: "dash", target: { col: 1, row: 2 } },
      disruptor: { unitId: "B2", action: "dash", target: { col: 1, row: 3 } },
    });
    // Turn 2: B1 dashes to Core (3,2), B2 dashes to (2,2)
    state = commitHumanTurn(state, {
      striker: { unitId: "B1", action: "dash", target: { col: 3, row: 2 } },
      disruptor: { unitId: "B2", action: "dash", target: { col: 2, row: 2 } },
    });
    expect(state.playerTelemetry.corePushCount).toBeGreaterThanOrEqual(2);
    expect(state.aiReadout.archetype).toBe("core-rush");
    expect(state.aiReadout.weights.coreControl).toBeGreaterThan(30);
  });

  it("adapts live when Blue fires repeated EMP pulses", () => {
    let state = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "booth-ai" });
    for (let t = 0; t < 2; t += 1) {
      state = commitHumanTurn(state, {
        striker: { unitId: "B1", action: "emp", direction: "E" },
        disruptor: { unitId: "B2", action: "emp", direction: "E" },
      });
    }
    expect(state.playerTelemetry.empFireCount).toBe(4);
    expect(state.aiReadout.archetype).toBe("flank-emp");
  });
});

describe("Full 12-Turn Match, Replay Determinism, Hotseat & Micro-Coach Dossier", () => {
  it("completes a full 12-turn Booth AI match cleanly and locks state after turn 12", () => {
    let state = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "booth-ai" });
    for (let t = 1; t <= MAX_TURNS; t += 1) {
      expect(state.status).toBe("playing");
      expect(state.turn).toBe(t);
      const blueOrders = createSuggestedTeamOrders(state, "blue");
      state = commitHumanTurn(state, blueOrders);
    }

    expect(state.status).toBe("completed");
    expect(state.history).toHaveLength(MAX_TURNS);
    expect(state.winner).not.toBeNull();
    expect(state.scores.blue + state.scores.red).toBeGreaterThan(0);

    // Attempting turn 13 must be a strict no-op
    const unchanged = commitHumanTurn(
      state,
      createSuggestedTeamOrders(state, "blue")
    );
    expect(unchanged).toBe(state);
  });

  it("replayMatchFromOrders reproduces bit-identical scores, unit positions, and FNV-1a replayDigestHex", () => {
    const config = { seedLabel: "C9-ARENA-FINALS", mode: "daily-seed" as const };
    let live = createMatch(config);
    const recordedOrders: TurnOrders[] = [];

    for (let t = 0; t < MAX_TURNS; t += 1) {
      const blueOrders = createSuggestedTeamOrders(live, "blue");
      const redOrders = chooseAdaptiveAiOrders(live);
      const pair: TurnOrders = { blue: blueOrders, red: redOrders };
      recordedOrders.push(pair);
      live = resolveTurn(live, pair);
    }

    const replayed = replayMatchFromOrders(config, recordedOrders);
    expect(replayed.replayDigestHex).toBe(live.replayDigestHex);
    expect(replayed.scores).toEqual(live.scores);
    expect(replayed.units).toEqual(live.units);
    expect(replayed.beacons).toEqual(live.beacons);
    expect(replayed.winner).toBe(live.winner);
  });

  it("supports 2-Player Hotseat mode with explicit independent Blue & Red commands", () => {
    let state = createMatch({ seedLabel: "C9-JETBRAINS-OPEN", mode: "hotseat" });
    for (let t = 0; t < 4; t += 1) {
      const blueOrders = createSuggestedTeamOrders(state, "blue");
      const redOrders = createSuggestedTeamOrders(state, "red");
      state = resolveTurn(state, { blue: blueOrders, red: redOrders });
    }
    expect(state.mode).toBe("hotseat");
    expect(state.history).toHaveLength(4);
    expect(state.turn).toBe(5);
  });

  it("correctly classifies Blue Victory, Red Victory, and Draw outcomes", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const makeFinal = (blueScore: number, redScore: number) => {
      const nearEnd: MatchState = {
        ...base,
        turn: MAX_TURNS,
        scores: { blue: blueScore, red: redScore },
      };
      return resolveTurn(nearEnd, {
        blue: {
          striker: { unitId: "B1", action: "dash", target: nearEnd.units.B1.pos },
          disruptor: { unitId: "B2", action: "dash", target: nearEnd.units.B2.pos },
        },
        red: {
          striker: { unitId: "R1", action: "dash", target: nearEnd.units.R1.pos },
          disruptor: { unitId: "R2", action: "dash", target: nearEnd.units.R2.pos },
        },
      });
    };

    expect(makeFinal(220, 140).winner).toBe("blue");
    expect(makeFinal(100, 180).winner).toBe("red");
    expect(makeFinal(160, 160).winner).toBe("draw");
  });

  it("generates exact 3-bullet Esports Micro-Coach summary, JSON dossier v1, and Markdown report", () => {
    let state = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "daily-seed" });
    for (let t = 0; t < MAX_TURNS; t += 1) {
      state = commitHumanTurn(state, createSuggestedTeamOrders(state, "blue"));
    }

    const summary = buildMatchSummary(state);
    expect(summary.bullets).toHaveLength(3);
    expect(summary.bullets.map((b) => b.category)).toEqual([
      "Tempo & Surge",
      "EMP & Sightlines",
      "Counter-Adaptation",
    ]);
    expect(["S", "A", "B", "C"]).toContain(summary.grade);
    expect(summary.pivotalTurn).toBeGreaterThanOrEqual(1);
    expect(summary.pivotalTurn).toBeLessThanOrEqual(MAX_TURNS);

    const dossier = buildJsonDossier(state);
    expect(dossier.schemaVersion).toBe("vaultrush.dossier.v1");
    expect(dossier.replayDigestHex).toBe(state.replayDigestHex);
    expect(dossier.turnLog).toHaveLength(MAX_TURNS);
    expect(dossier.coaching.bullets).toHaveLength(3);

    const md = buildMarkdownSummary(state);
    expect(md).toContain("VaultRush Arena");
    expect(md).toContain(state.replayDigestHex);
    expect(md).toContain("Tempo & Surge");
    expect(md).toContain("EMP & Sightlines");
    expect(md).toContain("Counter-Adaptation");
  });

  it("every historical TurnRecord retains a valid immutable board snapshot for Replay Scrubber", () => {
    let state = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "booth-ai" });
    for (let t = 0; t < 6; t += 1) {
      state = commitHumanTurn(state, createSuggestedTeamOrders(state, "blue"));
    }
    expect(state.history).toHaveLength(6);
    expect(state.initialSnapshot.scores).toEqual({ blue: 0, red: 0 });
    for (let i = 0; i < state.history.length; i += 1) {
      expect(state.history[i].turn).toBe(i + 1);
      expect(state.history[i].snapshotAfter.scores).toEqual(
        state.history[i].scoreAfter
      );
      expect(state.history[i].turnDigestHex).toHaveLength(8);
    }
  });
});
