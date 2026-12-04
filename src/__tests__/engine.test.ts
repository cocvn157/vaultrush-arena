import { describe, expect, it } from "vitest";
import {
  ARENA_COLS,
  ARENA_ROWS,
  BEACON_BASE_POINTS,
  CAPTURE_BONUS_POINTS,
  CORE_SURGE_MULTIPLIER,
  DAILY_SEED_PRESETS,
  EMP_STUN_BONUS_POINTS,
  FINAL_SURGE_START_TURN,
  MAX_TURNS,
  coordKey,
  createMatch,
  fnv1a32,
  fnv1a32Hex,
  formatCoordLabel,
  getIntactCoverAt,
  getLockableBeacons,
  getValidDashTargets,
  hashSeedString,
  inferCardinalDirection,
  isFinalSurgeTurn,
  isInsideArena,
  manhattanDist,
  mulberry32,
  resolveTurn,
  sameCoord,
  traceEmpBeam,
  type MatchState,
  type TurnOrders,
} from "../engine";

function holdOrders(state: MatchState): TurnOrders {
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

describe("PRNG & Seeded Board Determinism", () => {
  it("fnv1a32 returns identical unsigned 32-bit hashes for identical strings", () => {
    expect(fnv1a32("VAULTRUSH::C9-BOOTH-DAY1")).toBe(
      fnv1a32("VAULTRUSH::C9-BOOTH-DAY1")
    );
    expect(fnv1a32Hex("test-payload")).toHaveLength(8);
  });

  it("fnv1a32 produces distinct hashes for distinct seeds", () => {
    expect(hashSeedString("C9-BOOTH-DAY1")).not.toBe(
      hashSeedString("C9-ARENA-FINALS")
    );
    expect(hashSeedString("C9-ARENA-FINALS")).not.toBe(
      hashSeedString("C9-JETBRAINS-OPEN")
    );
  });

  it("mulberry32 generates identical deterministic float sequences in [0, 1)", () => {
    const a = mulberry32(123456);
    const b = mulberry32(123456);
    for (let i = 0; i < 20; i += 1) {
      const va = a();
      const vb = b();
      expect(va).toBe(vb);
      expect(va).toBeGreaterThanOrEqual(0);
      expect(va).toBeLessThan(1);
    }
  });

  it("createMatch normalizes case and produces identical initial board & digest", () => {
    const m1 = createMatch({ seedLabel: "c9-booth-day1", mode: "daily-seed" });
    const m2 = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "daily-seed" });
    expect(m1.replayDigestHex).toBe(m2.replayDigestHex);
    expect(m1.covers).toEqual(m2.covers);
    expect(m1.units).toEqual(m2.units);
  });

  it("generates strictly mirrored cover blocks across column 3 for all presets and custom seeds", () => {
    const seeds = [
      ...DAILY_SEED_PRESETS.map((p) => p.id),
      "CUSTOM-ALPHA-9",
      "CLOUD9-BERLIN-26",
      "JETBRAINS-JUNIE-01",
      "FINAL-BOSS-42",
    ];

    for (const seed of seeds) {
      const m = createMatch({ seedLabel: seed, mode: "daily-seed" });
      expect(m.covers).toHaveLength(4);
      const posSet = new Set(m.covers.map((c) => coordKey(c.pos)));
      for (const c of m.covers) {
        expect(c.hp).toBe(2);
        expect(c.maxHp).toBe(2);
        expect(isInsideArena(c.pos)).toBe(true);
        // Mirror tile must exist
        const mirrorKey = coordKey({ col: ARENA_COLS - 1 - c.pos.col, row: c.pos.row });
        expect(posSet.has(mirrorKey)).toBe(true);
        // Never overlaps beacons or spawns
        expect(c.pos.col).not.toBe(3);
        expect(c.pos.col).not.toBe(0);
        expect(c.pos.col).not.toBe(6);
      }
    }
  });

  it("places three beacons on column 3 (North, Core, South) and symmetric Strike Pairs", () => {
    const m = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "booth-ai" });
    expect(m.beacons.north.pos).toEqual({ col: 3, row: 0 });
    expect(m.beacons.core.pos).toEqual({ col: 3, row: 2 });
    expect(m.beacons.south.pos).toEqual({ col: 3, row: 4 });
    expect(m.units.B1.pos).toEqual({ col: 0, row: 1 });
    expect(m.units.B2.pos).toEqual({ col: 0, row: 3 });
    expect(m.units.R1.pos).toEqual({ col: 6, row: 1 });
    expect(m.units.R2.pos).toEqual({ col: 6, row: 3 });
  });

  it("formatCoordLabel formats grid coordinates A1..G5 accurately", () => {
    expect(formatCoordLabel({ col: 0, row: 0 })).toBe("A1");
    expect(formatCoordLabel({ col: 3, row: 2 })).toBe("D3");
    expect(formatCoordLabel({ col: 6, row: 4 })).toBe("G5");
  });

  it("helper geometry functions work accurately", () => {
    expect(isInsideArena({ col: 0, row: 0 })).toBe(true);
    expect(isInsideArena({ col: ARENA_COLS - 1, row: ARENA_ROWS - 1 })).toBe(true);
    expect(isInsideArena({ col: -1, row: 0 })).toBe(false);
    expect(isInsideArena({ col: ARENA_COLS, row: 2 })).toBe(false);
    expect(manhattanDist({ col: 1, row: 1 }, { col: 3, row: 2 })).toBe(3);
    expect(inferCardinalDirection({ col: 2, row: 2 }, { col: 2, row: 0 })).toBe("N");
    expect(inferCardinalDirection({ col: 2, row: 2 }, { col: 5, row: 2 })).toBe("E");
    expect(inferCardinalDirection({ col: 2, row: 2 }, { col: 2, row: 4 })).toBe("S");
    expect(inferCardinalDirection({ col: 2, row: 2 }, { col: 0, row: 2 })).toBe("W");
    expect(inferCardinalDirection({ col: 2, row: 2 }, { col: 3, row: 3 })).toBeNull();
  });
});

describe("Dash BFS, Cover Obstacles & Collision Resolution", () => {
  it("valid dash targets exclude intact cover tiles and stay within BFS distance 2", () => {
    const m = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    // C9-BOOTH-DAY1 has cover at (2,1), (4,1), (2,3), (4,3)
    const targets = getValidDashTargets(m.units, m.covers, "B1");
    expect(targets.some((t) => sameCoord(t, { col: 2, row: 1 }))).toBe(false);
    expect(targets.some((t) => sameCoord(t, { col: 1, row: 1 }))).toBe(true);
    expect(targets.some((t) => sameCoord(t, { col: 1, row: 2 }))).toBe(true);
    expect(targets.some((t) => sameCoord(t, { col: 0, row: 1 }))).toBe(true);
    for (const t of targets) {
      expect(manhattanDist(m.units.B1.pos, t)).toBeLessThanOrEqual(2);
    }
  });

  it("cannot jump through an intact cover wall directly blocking a straight line", () => {
    const m = createMatch({ seedLabel: "C9-ARENA-FINALS", mode: "hotseat" });
    // Put B1 at (1,2); cover is at (2,2) -> (3,2) is distance 2 straight through cover, must be unreachable in 2 BFS steps
    const customState: MatchState = {
      ...m,
      units: {
        ...m.units,
        B1: { ...m.units.B1, pos: { col: 1, row: 2 } },
      },
    };
    const targets = getValidDashTargets(customState.units, customState.covers, "B1");
    expect(targets.some((t) => sameCoord(t, { col: 3, row: 2 }))).toBe(false);
    expect(targets.some((t) => sameCoord(t, { col: 2, row: 1 }))).toBe(true);
    expect(targets.some((t) => sameCoord(t, { col: 2, row: 3 }))).toBe(true);
  });

  it("bounces both units back when two units dash into the exact same tile", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 2, row: 2 } },
        R1: { ...base.units.R1, pos: { col: 4, row: 2 } },
      },
    };
    const orders = holdOrders(state);
    const next = resolveTurn(state, {
      blue: {
        ...orders.blue,
        striker: { unitId: "B1", action: "dash", target: { col: 3, row: 2 } },
      },
      red: {
        ...orders.red,
        striker: { unitId: "R1", action: "dash", target: { col: 3, row: 2 } },
      },
    });
    expect(next.units.B1.pos).toEqual({ col: 2, row: 2 });
    expect(next.units.R1.pos).toEqual({ col: 4, row: 2 });
    const bounces = next.history[0].events.filter((e) => e.kind === "collision-bounce");
    expect(bounces).toHaveLength(2);
  });

  it("bounces both units back on head-on tile swap", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 3, row: 1 } },
        R1: { ...base.units.R1, pos: { col: 3, row: 2 } },
      },
    };
    const orders = holdOrders(state);
    const next = resolveTurn(state, {
      blue: {
        ...orders.blue,
        striker: { unitId: "B1", action: "dash", target: { col: 3, row: 2 } },
      },
      red: {
        ...orders.red,
        striker: { unitId: "R1", action: "dash", target: { col: 3, row: 1 } },
      },
    });
    expect(next.units.B1.pos).toEqual({ col: 3, row: 1 });
    expect(next.units.R1.pos).toEqual({ col: 3, row: 2 });
  });

  it("bounces a dashing unit back when target tile is held by a stationary unit", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 2, row: 2 } },
        R1: { ...base.units.R1, pos: { col: 3, row: 2 } },
      },
    };
    const orders = holdOrders(state);
    const next = resolveTurn(state, {
      blue: {
        ...orders.blue,
        striker: { unitId: "B1", action: "dash", target: { col: 3, row: 2 } },
      },
      red: orders.red,
    });
    expect(next.units.B1.pos).toEqual({ col: 2, row: 2 });
    expect(next.units.R1.pos).toEqual({ col: 3, row: 2 });
  });

  it("blocks invalid out-of-range dash orders cleanly without crashing", () => {
    const state = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const orders = holdOrders(state);
    const next = resolveTurn(state, {
      blue: {
        ...orders.blue,
        striker: { unitId: "B1", action: "dash", target: { col: 5, row: 4 } },
      },
      red: orders.red,
    });
    expect(next.units.B1.pos).toEqual(state.units.B1.pos);
    expect(next.history[0].events.some((e) => e.kind === "dash-blocked")).toBe(true);
  });
});

describe("Simultaneous Priority: EMP Pulse -> Dash -> Beacon Lock", () => {
  it("EMP Pulse resolves BEFORE Dash and cancels the stunned enemy's movement", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B2: { ...base.units.B2, pos: { col: 1, row: 2 } },
        R1: { ...base.units.R1, pos: { col: 4, row: 2 } },
      },
    };
    const orders = holdOrders(state);
    const next = resolveTurn(state, {
      blue: {
        ...orders.blue,
        disruptor: { unitId: "B2", action: "emp", direction: "E" },
      },
      red: {
        ...orders.red,
        striker: { unitId: "R1", action: "dash", target: { col: 3, row: 2 } },
      },
    });
    // Disruptor EMP range 4 hits R1 at distance 3 before R1 can dash!
    expect(next.units.R1.stunnedLastTurn).toBe(true);
    expect(next.units.R1.pos).toEqual({ col: 4, row: 2 });
    expect(next.scores.blue).toBe(EMP_STUN_BONUS_POINTS);
    expect(
      next.history[0].events.some(
        (e) => e.kind === "action-canceled" && e.unitId === "R1"
      )
    ).toBe(true);
  });

  it("EMP Pulse resolves BEFORE Beacon Lock and cancels enemy beacon capture", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 1, row: 2 } },
        R1: { ...base.units.R1, pos: { col: 3, row: 2 } },
      },
    };
    const orders = holdOrders(state);
    const next = resolveTurn(state, {
      blue: {
        ...orders.blue,
        striker: { unitId: "B1", action: "emp", direction: "E" },
      },
      red: {
        ...orders.red,
        striker: { unitId: "R1", action: "lock", beaconId: "core" },
      },
    });
    expect(next.units.R1.stunnedLastTurn).toBe(true);
    expect(next.beacons.core.owner).toBeNull();
    expect(next.scores.red).toBe(0);
    expect(next.scores.blue).toBe(EMP_STUN_BONUS_POINTS);
  });

  it("simultaneous mutual EMP Pulses stun both units fairly", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 2, row: 2 } },
        R1: { ...base.units.R1, pos: { col: 4, row: 2 } },
      },
    };
    const orders = holdOrders(state);
    const next = resolveTurn(state, {
      blue: {
        ...orders.blue,
        striker: { unitId: "B1", action: "emp", direction: "E" },
      },
      red: {
        ...orders.red,
        striker: { unitId: "R1", action: "emp", direction: "W" },
      },
    });
    expect(next.units.B1.stunnedLastTurn).toBe(true);
    expect(next.units.R1.stunnedLastTurn).toBe(true);
    expect(next.scores.blue).toBe(EMP_STUN_BONUS_POINTS);
    expect(next.scores.red).toBe(EMP_STUN_BONUS_POINTS);
  });

  it("EMP beam stops at intact cover, shields unit behind it, and shatters cover after 2 hits", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    // Cover exists at (2,1) with 2 HP
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B2: { ...base.units.B2, pos: { col: 0, row: 1 } },
        B1: { ...base.units.B1, pos: { col: 0, row: 0 } },
        R1: { ...base.units.R1, pos: { col: 3, row: 1 } },
      },
    };
    const trace1 = traceEmpBeam(state.units.B2.pos, "E", 4, state.covers);
    expect(trace1.hitCover?.pos).toEqual({ col: 2, row: 1 });
    expect(trace1.tiles).toEqual([
      { col: 1, row: 1 },
      { col: 2, row: 1 },
    ]);

    const orders1 = holdOrders(state);
    const turn1 = resolveTurn(state, {
      blue: {
        ...orders1.blue,
        disruptor: { unitId: "B2", action: "emp", direction: "E" },
      },
      red: orders1.red,
    });
    // R1 behind cover is protected, cover HP drops 2 -> 1
    expect(turn1.units.R1.stunnedLastTurn).toBe(false);
    expect(getIntactCoverAt(turn1.covers, { col: 2, row: 1 })?.hp).toBe(1);

    // Second EMP shatters cover (HP 1 -> 0)
    const orders2 = holdOrders(turn1);
    const turn2 = resolveTurn(turn1, {
      blue: {
        ...orders2.blue,
        disruptor: { unitId: "B2", action: "emp", direction: "E" },
      },
      red: orders2.red,
    });
    expect(getIntactCoverAt(turn2.covers, { col: 2, row: 1 })).toBeNull();
    expect(turn2.history[1].events.some((e) => e.kind === "cover-destroyed")).toBe(true);

    // Third EMP now passes straight through shattered tile and stuns R1
    const orders3 = holdOrders(turn2);
    const turn3 = resolveTurn(turn2, {
      blue: {
        ...orders3.blue,
        disruptor: { unitId: "B2", action: "emp", direction: "E" },
      },
      red: orders3.red,
    });
    expect(turn3.units.R1.stunnedLastTurn).toBe(true);
  });

  it("EMP strips fortification on fortified enemy beacon and neutralizes unfortified enemy beacon", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B2: { ...base.units.B2, pos: { col: 0, row: 2 } },
      },
      beacons: {
        ...base.beacons,
        core: { ...base.beacons.core, owner: "red", fortified: true },
      },
    };
    const o1 = holdOrders(state);
    const t1 = resolveTurn(state, {
      blue: { ...o1.blue, disruptor: { unitId: "B2", action: "emp", direction: "E" } },
      red: o1.red,
    });
    expect(t1.beacons.core.owner).toBe("red");
    expect(t1.beacons.core.fortified).toBe(false);

    const o2 = holdOrders(t1);
    const t2 = resolveTurn(t1, {
      blue: { ...o2.blue, disruptor: { unitId: "B2", action: "emp", direction: "E" } },
      red: o2.red,
    });
    expect(t2.beacons.core.owner).toBeNull();
    expect(t2.beacons.core.fortified).toBe(false);
  });

  it("friendly fire EMP does not stun own teammate", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B2: { ...base.units.B2, pos: { col: 0, row: 2 } },
        B1: { ...base.units.B1, pos: { col: 2, row: 2 } },
      },
    };
    const o = holdOrders(state);
    const next = resolveTurn(state, {
      blue: {
        striker: { unitId: "B1", action: "dash", target: { col: 3, row: 2 } },
        disruptor: { unitId: "B2", action: "emp", direction: "E" },
      },
      red: o.red,
    });
    expect(next.units.B1.stunnedLastTurn).toBe(false);
    expect(next.units.B1.pos).toEqual({ col: 3, row: 2 });
  });
});

describe("Beacon Lock, Contested Relays & Final Surge 2x Scoring", () => {
  it("getLockableBeacons requires Manhattan distance <= 1", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    expect(getLockableBeacons(base.units.B1, base.beacons)).toEqual([]);
    const nearCore = { ...base.units.B1, pos: { col: 2, row: 2 } };
    expect(getLockableBeacons(nearCore, base.beacons)).toEqual(["core"]);
    const onNorth = { ...base.units.B1, pos: { col: 3, row: 0 } };
    expect(getLockableBeacons(onNorth, base.beacons)).toEqual(["north"]);
  });

  it("Striker Beacon Lock captures and fortifies in 1 turn, awarding capture bonus + base score", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 2, row: 2 } },
      },
    };
    const o = holdOrders(state);
    const next = resolveTurn(state, {
      blue: { ...o.blue, striker: { unitId: "B1", action: "lock", beaconId: "core" } },
      red: o.red,
    });
    expect(next.beacons.core.owner).toBe("blue");
    expect(next.beacons.core.fortified).toBe(true);
    expect(next.scores.blue).toBe(CAPTURE_BONUS_POINTS + BEACON_BASE_POINTS);
  });

  it("Disruptor Beacon Lock captures neutral unfortified, and breaches enemy fortification first", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B2: { ...base.units.B2, pos: { col: 3, row: 4 } },
      },
      beacons: {
        ...base.beacons,
        south: { ...base.beacons.south, owner: "red", fortified: true },
      },
    };
    const o1 = holdOrders(state);
    const t1 = resolveTurn(state, {
      blue: { ...o1.blue, disruptor: { unitId: "B2", action: "lock", beaconId: "south" } },
      red: o1.red,
    });
    expect(t1.beacons.south.owner).toBe("red");
    expect(t1.beacons.south.fortified).toBe(false);

    const o2 = holdOrders(t1);
    const t2 = resolveTurn(t1, {
      blue: { ...o2.blue, disruptor: { unitId: "B2", action: "lock", beaconId: "south" } },
      red: o2.red,
    });
    expect(t2.beacons.south.owner).toBe("blue");
  });

  it("equal simultaneous lock power contests a beacon and strips fortification", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 2, row: 2 } },
        R1: { ...base.units.R1, pos: { col: 4, row: 2 } },
      },
      beacons: {
        ...base.beacons,
        core: { ...base.beacons.core, owner: "blue", fortified: true },
      },
    };
    const o = holdOrders(state);
    const next = resolveTurn(state, {
      blue: { ...o.blue, striker: { unitId: "B1", action: "lock", beaconId: "core" } },
      red: { ...o.red, striker: { unitId: "R1", action: "lock", beaconId: "core" } },
    });
    expect(next.beacons.core.fortified).toBe(false);
    expect(next.history[0].events.some((e) => e.kind === "beacon-contested")).toBe(true);
  });

  it("Striker (power 2) beats Disruptor (power 1) on simultaneous beacon contest", () => {
    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const state: MatchState = {
      ...base,
      units: {
        ...base.units,
        B1: { ...base.units.B1, pos: { col: 2, row: 2 } },
        R2: { ...base.units.R2, pos: { col: 4, row: 2 } },
      },
    };
    const o = holdOrders(state);
    const next = resolveTurn(state, {
      blue: { ...o.blue, striker: { unitId: "B1", action: "lock", beaconId: "core" } },
      red: { ...o.red, disruptor: { unitId: "R2", action: "lock", beaconId: "core" } },
    });
    expect(next.beacons.core.owner).toBe("blue");
  });

  it("awards 2x points (+40) for Core strictly during Final Surge turns 9..12 while flanks stay +20", () => {
    expect(isFinalSurgeTurn(8)).toBe(false);
    expect(isFinalSurgeTurn(FINAL_SURGE_START_TURN)).toBe(true);
    expect(isFinalSurgeTurn(MAX_TURNS)).toBe(true);

    const base = createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "hotseat" });
    const turn8State: MatchState = {
      ...base,
      turn: 8,
      beacons: {
        north: { ...base.beacons.north, owner: "blue", fortified: true },
        core: { ...base.beacons.core, owner: "blue", fortified: true },
        south: { ...base.beacons.south, owner: "red", fortified: true },
      },
    };

    // Turn 8 (pre-surge): Blue gets 20 (north) + 20 (core) = 40; Red gets 20 (south)
    const afterT8 = resolveTurn(turn8State, holdOrders(turn8State));
    expect(afterT8.scores.blue).toBe(BEACON_BASE_POINTS * 2);
    expect(afterT8.scores.red).toBe(BEACON_BASE_POINTS);

    // Turn 9 (Final Surge): Blue gets 20 (north) + 40 (core 2x) = +60; Red gets +20 (south)
    const afterT9 = resolveTurn(afterT8, holdOrders(afterT8));
    expect(afterT9.scores.blue - afterT8.scores.blue).toBe(
      BEACON_BASE_POINTS + BEACON_BASE_POINTS * CORE_SURGE_MULTIPLIER
    );
    expect(afterT9.scores.red - afterT8.scores.red).toBe(BEACON_BASE_POINTS);
    expect(afterT9.history[1].isFinalSurge).toBe(true);
  });

  it("enforces unique non-cover tile invariant across 12 chaotic turns", () => {
    let state = createMatch({ seedLabel: "C9-JETBRAINS-OPEN", mode: "booth-ai" });
    for (let t = 0; t < MAX_TURNS; t += 1) {
      const blueStrikerTargets = getValidDashTargets(state.units, state.covers, "B1");
      const blueDisruptorTargets = getValidDashTargets(state.units, state.covers, "B2");
      const redStrikerTargets = getValidDashTargets(state.units, state.covers, "R1");
      const redDisruptorTargets = getValidDashTargets(state.units, state.covers, "R2");

      state = resolveTurn(state, {
        blue: {
          striker: {
            unitId: "B1",
            action: "dash",
            target: blueStrikerTargets[t % blueStrikerTargets.length],
          },
          disruptor: {
            unitId: "B2",
            action: "dash",
            target: blueDisruptorTargets[(t + 2) % blueDisruptorTargets.length],
          },
        },
        red: {
          striker: {
            unitId: "R1",
            action: "dash",
            target: redStrikerTargets[(t + 1) % redStrikerTargets.length],
          },
          disruptor: {
            unitId: "R2",
            action: "dash",
            target: redDisruptorTargets[(t + 3) % redDisruptorTargets.length],
          },
        },
      });

      const keys = Object.values(state.units).map((u) => coordKey(u.pos));
      expect(new Set(keys).size).toBe(4);
      for (const u of Object.values(state.units)) {
        expect(getIntactCoverAt(state.covers, u.pos)).toBeNull();
      }
    }
    expect(state.status).toBe("completed");
  });
});
