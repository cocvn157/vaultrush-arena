import { describe, expect, it } from "vitest";
import {
  ALL_BEACON_IDS,
  ALL_CARDINAL_DIRS,
  BEACON_BASE_POINTS,
  CAPTURE_BONUS_POINTS,
  CORE_SURGE_MULTIPLIER,
  DAILY_SEED_PRESETS,
  EMP_STUN_BONUS_POINTS,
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
  fnv1a32,
  getBeaconAt,
  getIntactCoverAt,
  getLockableBeacons,
  getTeamUnitIds,
  getValidDashTargets,
  manhattanDist,
  replayMatchFromOrders,
  resolveTurn,
  sameCoord,
  traceEmpBeam,
  type MatchState,
  type TurnOrders,
} from "../engine";

function makeHold(state: MatchState): TurnOrders {
  return {
    blue: {
      striker: { unitId: "B1", action: "dash", target: state.units.B1.pos },
      disruptor: { unitId: "B2", action: "dash", target: state.units.B2.pos },
    },
    red: {
      striker: { unitId: "R1", action: "dash", target: state.units.R1.pos },
      disruptor: { unitId: "R2", action: "dash", target: state.units.R2.pos },
    },
  };
}

describe("Extended Tactical & Scoring Invariants", () => {
  it("Striker EMP range is strictly 3 and Disruptor EMP range is strictly 4", () => {
    const m = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    expect(m.units.B1.empRange).toBe(3);
    expect(m.units.R1.empRange).toBe(3);
    expect(m.units.B2.empRange).toBe(4);
    expect(m.units.R2.empRange).toBe(4);
    expect(m.units.B1.lockPower).toBe(2);
    expect(m.units.B2.lockPower).toBe(1);
  });

  it("EMP beam clips at arena wall without out-of-bounds coordinates", () => {
    const m = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const west = traceEmpBeam({ col: 0, row: 0 }, "W", 4, m.covers);
    expect(west.tiles).toEqual([]);
    const north = traceEmpBeam({ col: 0, row: 1 }, "N", 4, m.covers);
    expect(north.tiles).toEqual([{ col: 0, row: 0 }]);
    const east = traceEmpBeam({ col: 5, row: 0 }, "E", 4, m.covers);
    expect(east.tiles).toEqual([{ col: 6, row: 0 }]);
    const south = traceEmpBeam({ col: 0, row: 3 }, "S", 4, m.covers);
    expect(south.tiles).toEqual([{ col: 0, row: 4 }]);
  });

  it("EMP beam does NOT hit enemy beyond unit empRange (3 vs 4)", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 0, row: 2 } },
        R1: { ...base.units.R1, pos: { col: 4, row: 2 } },
      },
    };
    // Distance is 4: Striker (range 3) must miss
    const o1 = makeHold(state);
    const miss = resolveTurn(state, {
      blue: { ...o1.blue, striker: { unitId: "B1", action: "emp", direction: "E" } },
      red: o1.red,
    });
    expect(miss.units.R1.stunnedLastTurn).toBe(false);

    // Put Disruptor at (0,2): range 4 must hit R1 at (4,2)
    const state2: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 0, row: 0 } },
        B2: { ...base.units.B2, pos: { col: 0, row: 2 } },
        R1: { ...base.units.R1, pos: { col: 4, row: 2 } },
      },
    };
    const o2 = makeHold(state2);
    const hit = resolveTurn(state2, {
      blue: { ...o2.blue, disruptor: { unitId: "B2", action: "emp", direction: "E" } },
      red: o2.red,
    });
    expect(hit.units.R1.stunnedLastTurn).toBe(true);
  });

  it("single EMP pulse can stun both enemy units if aligned on same orthogonal lane", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B2: { ...base.units.B2, pos: { col: 1, row: 2 } },
        R1: { ...base.units.R1, pos: { col: 3, row: 2 } },
        R2: { ...base.units.R2, pos: { col: 5, row: 2 } },
      },
    };
    const o = makeHold(state);
    const next = resolveTurn(state, {
      blue: { ...o.blue, disruptor: { unitId: "B2", action: "emp", direction: "E" } },
      red: o.red,
    });
    expect(next.units.R1.stunnedLastTurn).toBe(true);
    expect(next.units.R2.stunnedLastTurn).toBe(true);
    expect(next.scores.blue).toBe(EMP_STUN_BONUS_POINTS * 2);
  });

  it("simultaneous double-EMP on the same cover block shatters it in 1 turn (2 HP -> 0 HP)", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    // Cover at (2,1)
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 1, row: 1 } },
        R1: { ...base.units.R1, pos: { col: 3, row: 1 } },
      },
    };
    const o = makeHold(state);
    const next = resolveTurn(state, {
      blue: { ...o.blue, striker: { unitId: "B1", action: "emp", direction: "E" } },
      red: { ...o.red, striker: { unitId: "R1", action: "emp", direction: "W" } },
    });
    expect(getIntactCoverAt(next.covers, { col: 2, row: 1 })).toBeNull();
    expect(next.units.B1.stunnedLastTurn).toBe(false);
    expect(next.units.R1.stunnedLastTurn).toBe(false);
  });

  it("beacon lock from distance > 1 is safely ignored and awards zero points", () => {
    const state = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const o = makeHold(state);
    const next = resolveTurn(state, {
      blue: { ...o.blue, striker: { unitId: "B1", action: "lock", beaconId: "core" } },
      red: o.red,
    });
    expect(next.beacons.core.owner).toBeNull();
    expect(next.scores.blue).toBe(0);
  });

  it("fortifying an already-owned unfortified beacon grants fortified=true without duplicate capture bonus", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B2: { ...base.units.B2, pos: { col: 3, row: 4 } },
      },
      beacons: {
        ...base.beacons,
        south: { ...base.beacons.south, owner: "blue", fortified: false },
      },
    };
    const o = makeHold(state);
    const next = resolveTurn(state, {
      blue: { ...o.blue, disruptor: { unitId: "B2", action: "lock", beaconId: "south" } },
      red: o.red,
    });
    expect(next.beacons.south.owner).toBe("blue");
    expect(next.beacons.south.fortified).toBe(true);
    // Only base hold score, no +10 flip capture bonus
    expect(next.scores.blue).toBe(BEACON_BASE_POINTS);
  });

  it("Double-Lock Split telemetry increments when Striker and Disruptor lock two distinct beacons on one turn", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 3, row: 0 } },
        B2: { ...base.units.B2, pos: { col: 3, row: 4 } },
      },
    };
    const o = makeHold(state);
    const next = resolveTurn(state, {
      blue: {
        striker: { unitId: "B1", action: "lock", beaconId: "north" },
        disruptor: { unitId: "B2", action: "lock", beaconId: "south" },
      },
      red: o.red,
    });
    expect(next.playerTelemetry.doubleLockTurns).toBe(1);
    expect(next.beacons.north.owner).toBe("blue");
    expect(next.beacons.south.owner).toBe("blue");
    expect(next.scores.blue).toBe((CAPTURE_BONUS_POINTS + BEACON_BASE_POINTS) * 2);
  });

  it("total points awarded on any turn strictly equals sum of event points for each team", () => {
    let state = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "booth-ai" });
    for (let t = 0; t < MAX_TURNS; t += 1) {
      state = commitHumanTurn(state, createSuggestedTeamOrders(state, "blue"));
      const rec = state.history[t];
      const eventBlue = rec.events
        .filter((e) => e.team === "blue" && typeof e.points === "number")
        .reduce((acc, e) => acc + (e.points ?? 0), 0);
      const eventRed = rec.events
        .filter((e) => e.team === "red" && typeof e.points === "number")
        .reduce((acc, e) => acc + (e.points ?? 0), 0);
      expect(rec.scoreDelta.blue).toBe(eventBlue);
      expect(rec.scoreDelta.red).toBe(eventRed);
    }
  });

  it("Surge points tracked in telemetry exactly match turn deltas across turns 9..12", () => {
    let state = createMatch({ seedLabel: "C9-ARENA-FINALS", mode: "booth-ai" });
    for (let t = 0; t < MAX_TURNS; t += 1) {
      state = commitHumanTurn(state, createSuggestedTeamOrders(state, "blue"));
    }
    const surgeHistory = state.history.filter((r) => r.isFinalSurge);
    expect(surgeHistory).toHaveLength(4);
    expect(surgeHistory.map((r) => r.turn)).toEqual([9, 10, 11, 12]);
    const blueSurge = surgeHistory.reduce((s, r) => s + r.scoreDelta.blue, 0);
    const redSurge = surgeHistory.reduce((s, r) => s + r.scoreDelta.red, 0);
    expect(state.playerTelemetry.surgeBluePoints).toBe(blueSurge);
    expect(state.playerTelemetry.surgeRedPoints).toBe(redSurge);
  });

  it.each(DAILY_SEED_PRESETS.map((p) => p.id))(
    "full 12-turn AI match on preset seed %s finishes cleanly and replays bit-identically",
    (seedId) => {
      const config = { seedLabel: seedId, mode: "daily-seed" as const };
      let live = createMatch(config);
      const orderLog: TurnOrders[] = [];

      for (let t = 0; t < MAX_TURNS; t += 1) {
        const blue = createSuggestedTeamOrders(live, "blue");
        const red = chooseAdaptiveAiOrders(live);
        const turnOrders: TurnOrders = { blue, red };
        orderLog.push(turnOrders);
        live = resolveTurn(live, turnOrders);
      }

      expect(live.status).toBe("completed");
      expect(live.history).toHaveLength(MAX_TURNS);
      const replayed = replayMatchFromOrders(config, orderLog);
      expect(replayed.replayDigestHex).toBe(live.replayDigestHex);
      expect(replayed.scores).toEqual(live.scores);
    }
  );

  it("all 3 daily presets generate distinct cover placements", () => {
    const coversBySeed = DAILY_SEED_PRESETS.map((p) => {
      const m = createMatch({ seedLabel: p.id, mode: "daily-seed" });
      return m.covers.map((c) => `${c.pos.col},${c.pos.row}`).join("|");
    });
    expect(new Set(coversBySeed).size).toBe(DAILY_SEED_PRESETS.length);
  });

  it("getBeaconAt locates exact beacon tiles and returns null elsewhere", () => {
    const m = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "booth-ai" });
    expect(getBeaconAt(m.beacons, { col: 3, row: 0 })?.id).toBe("north");
    expect(getBeaconAt(m.beacons, { col: 3, row: 2 })?.id).toBe("core");
    expect(getBeaconAt(m.beacons, { col: 3, row: 4 })?.id).toBe("south");
    expect(getBeaconAt(m.beacons, { col: 3, row: 1 })).toBeNull();
  });

  it("getTeamUnitIds maps blue and red Strike Pairs accurately", () => {
    expect(getTeamUnitIds("blue")).toEqual({ striker: "B1", disruptor: "B2" });
    expect(getTeamUnitIds("red")).toEqual({ striker: "R1", disruptor: "R2" });
  });

  it("holding Core for all 4 Final Surge turns yields exactly 160 Core points", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    let state: MatchState = {
      ...base,
      turn: 9,
      beacons: {
        ...base.beacons,
        core: { ...base.beacons.core, owner: "blue", fortified: true },
      },
    };
    for (let t = 9; t <= 12; t += 1) {
      state = resolveTurn(state, makeHold(state));
    }
    expect(state.status).toBe("completed");
    expect(state.scores.blue).toBe(4 * BEACON_BASE_POINTS * CORE_SURGE_MULTIPLIER);
  });

  it("combined Blue Striker + Disruptor Lock (power 3) beats Red Striker Lock (power 2)", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 2, row: 2 } },
        B2: { ...base.units.B2, pos: { col: 3, row: 1 } },
        R1: { ...base.units.R1, pos: { col: 4, row: 2 } },
      },
    };
    const o = makeHold(state);
    const next = resolveTurn(state, {
      blue: {
        striker: { unitId: "B1", action: "lock", beaconId: "core" },
        disruptor: { unitId: "B2", action: "lock", beaconId: "core" },
      },
      red: {
        ...o.red,
        striker: { unitId: "R1", action: "lock", beaconId: "core" },
      },
    });
    expect(next.beacons.core.owner).toBe("blue");
  });

  it("stunnedLastTurn clears automatically on the subsequent turn if not stunned again", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 1, row: 2 } },
        R1: { ...base.units.R1, pos: { col: 3, row: 2 } },
      },
    };
    const o1 = makeHold(state);
    const t1 = resolveTurn(state, {
      blue: { ...o1.blue, striker: { unitId: "B1", action: "emp", direction: "E" } },
      red: o1.red,
    });
    expect(t1.units.R1.stunnedLastTurn).toBe(true);

    const t2 = resolveTurn(t1, makeHold(t1));
    expect(t2.units.R1.stunnedLastTurn).toBe(false);
  });

  it("chain-blocking collision (A dashes into B while B dashes into stationary C) bounces both safely", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 1, row: 2 } },
        B2: { ...base.units.B2, pos: { col: 2, row: 2 } },
        R1: { ...base.units.R1, pos: { col: 3, row: 2 } },
      },
    };
    const o = makeHold(state);
    const next = resolveTurn(state, {
      blue: {
        striker: { unitId: "B1", action: "dash", target: { col: 2, row: 2 } },
        disruptor: { unitId: "B2", action: "dash", target: { col: 3, row: 2 } },
      },
      red: o.red,
    });
    expect(next.units.B1.pos).toEqual({ col: 1, row: 2 });
    expect(next.units.B2.pos).toEqual({ col: 2, row: 2 });
    expect(next.units.R1.pos).toEqual({ col: 3, row: 2 });
  });

  it("changing any single turn order alters the chained FNV-1a replayDigestHex", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const oA = makeHold(base);
    const oB: TurnOrders = {
      ...oA,
      blue: {
        ...oA.blue,
        striker: { unitId: "B1", action: "dash", target: { col: 1, row: 1 } },
      },
    };
    const mA = resolveTurn(base, oA);
    const mB = resolveTurn(base, oB);
    expect(mA.replayDigestHex).not.toBe(mB.replayDigestHex);
  });

  it("buildMatchSummary handles zero-EMP match gracefully without NaN", () => {
    let state = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    for (let t = 0; t < MAX_TURNS; t += 1) {
      state = resolveTurn(state, makeHold(state));
    }
    const summary = buildMatchSummary(state);
    expect(Number.isNaN(summary.empHitRatePct)).toBe(false);
    expect(Number.isNaN(summary.surgeSharePct)).toBe(false);
    expect(summary.bullets).toHaveLength(3);
    expect(summary.winner).toBe("draw");
  });

  it("buildJsonDossier and buildMarkdownSummary serialize cleanly as valid JSON & Markdown", () => {
    let state = createMatch({ seedLabel: "C9-JETBRAINS-OPEN", mode: "booth-ai" });
    for (let t = 0; t < 5; t += 1) {
      state = commitHumanTurn(state, createSuggestedTeamOrders(state, "blue"));
    }
    const dossier = buildJsonDossier(state);
    const jsonStr = JSON.stringify(dossier);
    const parsed = JSON.parse(jsonStr);
    expect(parsed.schemaVersion).toBe("vaultrush.dossier.v1");
    expect(parsed.turnLog).toHaveLength(5);

    const md = buildMarkdownSummary(state);
    expect(md.split("\n").length).toBeGreaterThan(8);
  });

  it("classifyPlayerTelemetry confidence stays bounded within [40, 96]", () => {
    const extreme = classifyPlayerTelemetry(
      {
        ...createInitialTelemetry(),
        turnsObserved: 12,
        corePushCount: 24,
        coreHoldTurns: 12,
      },
      12
    );
    expect(extreme.confidencePct).toBeGreaterThanOrEqual(40);
    expect(extreme.confidencePct).toBeLessThanOrEqual(96);
  });

  it("empty seed label falls back deterministically to C9-BOOTH-DAY1", () => {
    const a = createMatch({ seedLabel: "   ", mode: "daily-seed" });
    const b = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "daily-seed" });
    expect(a.seedLabel).toBe("C9-BOOTH-DAY1");
    expect(a.replayDigestHex).toBe(b.replayDigestHex);
  });

  it("ALL_BEACON_IDS and ALL_CARDINAL_DIRS expose expected canonical sets", () => {
    expect(ALL_BEACON_IDS).toEqual(["north", "core", "south"]);
    expect(ALL_CARDINAL_DIRS).toEqual(["N", "E", "S", "W"]);
    expect(fnv1a32("")).toBe(0x811c9dc5);
  });

  it("getLockableBeacons handles diagonal distance 2 as NOT lockable", () => {
    const m = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const diagUnit = { ...m.units.B1, pos: { col: 2, row: 1 } };
    expect(manhattanDist(diagUnit.pos, m.beacons.core.pos)).toBe(2);
    expect(getLockableBeacons(diagUnit, m.beacons)).toEqual([]);
  });

  it("getValidDashTargets allows moving through a shattered cover tile", () => {
    const m = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const shatteredCovers = m.covers.map((c) =>
      sameCoord(c.pos, { col: 2, row: 1 }) ? { ...c, hp: 0 } : c
    );
    const targets = getValidDashTargets(m.units, shatteredCovers, "B1");
    expect(targets.some((t) => sameCoord(t, { col: 2, row: 1 }))).toBe(true);
  });

  it("EMP firing into empty lane still records emp-fire event and visual beam without stuns", () => {
    const m = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const o = makeHold(m);
    const next = resolveTurn(m, {
      blue: { ...o.blue, striker: { unitId: "B1", action: "emp", direction: "N" } },
      red: o.red,
    });
    expect(next.history[0].beams).toHaveLength(1);
    expect(next.history[0].beams[0].hitUnits).toEqual([]);
    expect(next.history[0].events.some((e) => e.kind === "emp-fire")).toBe(true);
  });

  it("AI adapts to Flank EMP vs Balanced with distinct coverUse weights", () => {
    const bal = classifyPlayerTelemetry(createInitialTelemetry(), 1);
    const emp = classifyPlayerTelemetry(
      { ...createInitialTelemetry(), turnsObserved: 3, empFireCount: 5, empStunCount: 2 },
      4
    );
    expect(emp.weights.coverUse).toBeGreaterThan(bal.weights.coverUse);
    expect(emp.weights.empDisrupt).toBeGreaterThan(bal.weights.empDisrupt);
  });
});
