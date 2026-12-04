import { hashSeedString, mulberry32, fnv1a32Hex } from "./prng";
import {
  BEACON_BASE_POINTS,
  DISRUPTOR_DASH_RANGE,
  DISRUPTOR_EMP_RANGE,
  DISRUPTOR_LOCK_POWER,
  MAX_TURNS,
  STRIKER_DASH_RANGE,
  STRIKER_EMP_RANGE,
  STRIKER_LOCK_POWER,
  type AiReadout,
  type BeaconId,
  type BeaconState,
  type BoardSnapshot,
  type CoverBlock,
  type MatchConfig,
  type MatchState,
  type PlayerTelemetry,
  type UnitId,
  type UnitState,
} from "./types";

const BASELINE_AI_READOUT: AiReadout = {
  archetype: "balanced",
  archetypeLabel: "Balanced Opening",
  headline: "AI telemetry calibrated: watching Turn 1 lane commitment",
  detail:
    "Neutral weights across Core rush defense, flank EMP coverage, and split beacon contests.",
  weights: {
    coreControl: 30,
    empDisrupt: 25,
    flankCounter: 20,
    beaconLock: 25,
    coverUse: 15,
  },
  confidencePct: 40,
};

export function createInitialTelemetry(): PlayerTelemetry {
  return {
    turnsObserved: 0,
    corePushCount: 0,
    flankMoveCount: 0,
    empFireCount: 0,
    empStunCount: 0,
    lockActionCount: 0,
    doubleLockTurns: 0,
    stunTakenCount: 0,
    coreHoldTurns: 0,
    flankHoldTurns: 0,
    surgeBluePoints: 0,
    surgeRedPoints: 0,
  };
}

export function createInitialUnits(): Record<UnitId, UnitState> {
  return {
    B1: {
      id: "B1",
      team: "blue",
      role: "striker",
      callsign: "Blue Striker",
      pos: { col: 0, row: 1 },
      stunnedLastTurn: false,
      empRange: STRIKER_EMP_RANGE,
      dashRange: STRIKER_DASH_RANGE,
      lockPower: STRIKER_LOCK_POWER,
    },
    B2: {
      id: "B2",
      team: "blue",
      role: "disruptor",
      callsign: "Blue Disruptor",
      pos: { col: 0, row: 3 },
      stunnedLastTurn: false,
      empRange: DISRUPTOR_EMP_RANGE,
      dashRange: DISRUPTOR_DASH_RANGE,
      lockPower: DISRUPTOR_LOCK_POWER,
    },
    R1: {
      id: "R1",
      team: "red",
      role: "striker",
      callsign: "Red Striker",
      pos: { col: 6, row: 1 },
      stunnedLastTurn: false,
      empRange: STRIKER_EMP_RANGE,
      dashRange: STRIKER_DASH_RANGE,
      lockPower: STRIKER_LOCK_POWER,
    },
    R2: {
      id: "R2",
      team: "red",
      role: "disruptor",
      callsign: "Red Disruptor",
      pos: { col: 6, row: 3 },
      stunnedLastTurn: false,
      empRange: DISRUPTOR_EMP_RANGE,
      dashRange: DISRUPTOR_DASH_RANGE,
      lockPower: DISRUPTOR_LOCK_POWER,
    },
  };
}

export function createInitialBeacons(): Record<BeaconId, BeaconState> {
  return {
    north: {
      id: "north",
      label: "North",
      pos: { col: 3, row: 0 },
      owner: null,
      fortified: false,
    },
    core: {
      id: "core",
      label: "Core",
      pos: { col: 3, row: 2 },
      owner: null,
      fortified: false,
    },
    south: {
      id: "south",
      label: "South",
      pos: { col: 3, row: 4 },
      owner: null,
      fortified: false,
    },
  };
}

/**
 * Deterministically generates 2 mirrored pairs of destructible cover blocks (4 blocks total)
 * across columns 1/2 (mirrored to 5/4) so every seeded arena is strictly fair and tactical.
 * Presets guarantee crisp, distinct cover geometries for showcase seeds.
 */
export function generateSymmetricCovers(
  seedLabel: string,
  seedInt: number
): CoverBlock[] {
  const norm = seedLabel.trim().toUpperCase();
  let leftPairs: Array<{ col: number; row: number }>;

  if (norm === "C9-BOOTH-DAY1") {
    leftPairs = [
      { col: 2, row: 1 },
      { col: 2, row: 3 },
    ];
  } else if (norm === "C9-ARENA-FINALS") {
    leftPairs = [
      { col: 2, row: 2 },
      { col: 1, row: 0 },
    ];
  } else if (norm === "C9-JETBRAINS-OPEN") {
    leftPairs = [
      { col: 2, row: 0 },
      { col: 2, row: 4 },
    ];
  } else {
    const rng = mulberry32(seedInt);
    // Safe left-half tactical cover candidate slots (never blocking spawn or beacons)
    const candidates: Array<{ col: number; row: number }> = [
      { col: 2, row: 0 },
      { col: 2, row: 1 },
      { col: 2, row: 2 },
      { col: 2, row: 3 },
      { col: 2, row: 4 },
      { col: 1, row: 0 },
      { col: 1, row: 2 },
      { col: 1, row: 4 },
    ];
    const pool = [...candidates];
    const picked: Array<{ col: number; row: number }> = [];
    while (picked.length < 2 && pool.length > 0) {
      const idx = Math.floor(rng() * pool.length);
      const chosen = pool.splice(idx, 1)[0];
      // Prevent placing two adjacent cover blocks vertically on col 1 that wall off spawn
      if (
        picked.length === 1 &&
        picked[0].col === chosen.col &&
        Math.abs(picked[0].row - chosen.row) === 1 &&
        chosen.col === 1
      ) {
        continue;
      }
      picked.push(chosen);
    }
    leftPairs =
      picked.length === 2
        ? picked
        : [
            { col: 2, row: 1 },
            { col: 2, row: 3 },
          ];
  }

  const blocks: CoverBlock[] = [];
  leftPairs.forEach((pos, idx) => {
    const mirrorCol = 6 - pos.col;
    blocks.push({
      id: `C${idx * 2 + 1}`,
      pos: { col: pos.col, row: pos.row },
      hp: 2,
      maxHp: 2,
    });
    blocks.push({
      id: `C${idx * 2 + 2}`,
      pos: { col: mirrorCol, row: pos.row },
      hp: 2,
      maxHp: 2,
    });
  });

  return blocks;
}

export function serializeSnapshotForDigest(snapshot: BoardSnapshot): string {
  const unitPart = (["B1", "B2", "R1", "R2"] as const)
    .map((id) => {
      const u = snapshot.units[id];
      return `${id}:${u.pos.col},${u.pos.row},${u.stunnedLastTurn ? 1 : 0}`;
    })
    .join("|");
  const beaconPart = (["north", "core", "south"] as const)
    .map((id) => {
      const b = snapshot.beacons[id];
      return `${id}:${b.owner ?? "n"}:${b.fortified ? 1 : 0}`;
    })
    .join("|");
  const coverPart = snapshot.covers
    .map((c) => `${c.id}:${c.pos.col},${c.pos.row}:${c.hp}`)
    .join("|");
  return `${unitPart}#${beaconPart}#${coverPart}#${snapshot.scores.blue}-${snapshot.scores.red}`;
}

export function createMatch(config: MatchConfig): MatchState {
  const seedLabel = config.seedLabel.trim().toUpperCase() || "C9-BOOTH-DAY1";
  const seedInt = hashSeedString(seedLabel);
  const units = createInitialUnits();
  const beacons = createInitialBeacons();
  const covers = generateSymmetricCovers(seedLabel, seedInt);
  const scores = { blue: 0, red: 0 } as const;

  const initialSnapshot: BoardSnapshot = {
    units,
    beacons,
    covers,
    scores,
  };

  const replayDigestHex = fnv1a32Hex(
    `INIT|${seedLabel}|${config.mode}|${BEACON_BASE_POINTS}|${serializeSnapshotForDigest(
      initialSnapshot
    )}`
  );

  return {
    seedLabel,
    seedInt,
    mode: config.mode,
    turn: 1,
    maxTurns: MAX_TURNS,
    status: "playing",
    winner: null,
    units,
    beacons,
    covers,
    scores,
    initialSnapshot,
    history: [],
    playerTelemetry: createInitialTelemetry(),
    aiReadout: BASELINE_AI_READOUT,
    replayDigestHex,
  };
}
