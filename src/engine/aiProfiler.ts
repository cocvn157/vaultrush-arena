import { mulberry32 } from "./prng";
import {
  ALL_BEACON_IDS,
  ALL_CARDINAL_DIRS,
  getLockableBeacons,
  getValidDashTargets,
  isFinalSurgeTurn,
  manhattanDist,
  sameCoord,
  traceEmpBeam,
} from "./rules";
import {
  type AiProfileArchetype,
  type AiReadout,
  type AiStrategyWeights,
  type BeaconId,
  type Coord,
  type MatchState,
  type PlayerTelemetry,
  type TeamOrders,
  type UnitId,
  type UnitOrder,
} from "./types";

const ARCHETYPE_LABELS: Readonly<Record<AiProfileArchetype, string>> = {
  balanced: "Balanced Opening",
  "core-rush": "Aggressive Core Rush",
  "flank-emp": "Flank EMP Trap",
  "double-lock": "Double-Lock Split",
};

/**
 * Deterministically classifies observed Blue telemetry into an archetype
 * and computes adapted Red AI decision weights + broadcast readout.
 */
export function classifyPlayerTelemetry(
  telemetry: PlayerTelemetry,
  upcomingTurn: number
): AiReadout {
  const isSurge = isFinalSurgeTurn(upcomingTurn);

  if (telemetry.turnsObserved === 0) {
    return {
      archetype: "balanced",
      archetypeLabel: ARCHETYPE_LABELS.balanced,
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
  }

  const coreRushScore =
    telemetry.corePushCount * 2.2 + telemetry.coreHoldTurns * 1.4;
  const flankEmpScore =
    telemetry.empFireCount * 2.4 +
    telemetry.empStunCount * 1.6 +
    telemetry.flankMoveCount * 0.65;
  const doubleLockScore =
    telemetry.doubleLockTurns * 3.2 +
    telemetry.flankHoldTurns * 1.45 +
    telemetry.lockActionCount * 0.55;

  const ranked: Array<{ kind: AiProfileArchetype; score: number }> = [
    { kind: "core-rush" as const, score: coreRushScore },
    { kind: "flank-emp" as const, score: flankEmpScore },
    { kind: "double-lock" as const, score: doubleLockScore },
  ].sort((a, b) => b.score - a.score);

  const top = ranked[0];
  const second = ranked[1];
  const archetype: AiProfileArchetype = top.score >= 2.0 ? top.kind : "balanced";

  const margin = Math.max(0, top.score - second.score);
  const confidencePct = Math.min(
    96,
    Math.max(48, Math.round(52 + telemetry.turnsObserved * 4 + margin * 4))
  );

  let weights: AiStrategyWeights;
  let headline: string;
  let detail: string;

  if (archetype === "core-rush") {
    weights = {
      coreControl: isSurge ? 58 : 48,
      empDisrupt: 32,
      flankCounter: 12,
      beaconLock: 22,
      coverUse: 24,
    };
    headline =
      telemetry.empFireCount > 0
        ? `AI adapted: pre-shielding Core against Turn-${upcomingTurn} EMP rush`
        : `AI adapted: fortifying Core lane against Turn-${upcomingTurn} rush`;
    detail = isSurge
      ? "Final Surge 2x Core active. Red commits Striker fortification and center EMP denial."
      : "Detected repeated central commits. Red shifts priority to Core denial and stun interrupts.";
  } else if (archetype === "flank-emp") {
    weights = {
      coreControl: isSurge ? 36 : 22,
      empDisrupt: 48,
      flankCounter: 28,
      beaconLock: 20,
      coverUse: 38,
    };
    headline = `AI adapted: stepping off Turn-${upcomingTurn} EMP lines and counter-stunning flanks`;
    detail =
      "High player EMP cadence detected. Red elevates cover shielding and long-range Disruptor crossfire.";
  } else if (archetype === "double-lock") {
    weights = {
      coreControl: isSurge ? 38 : 24,
      empDisrupt: 26,
      flankCounter: 46,
      beaconLock: 36,
      coverUse: 14,
    };
    headline = `AI adapted: contesting North-South split with Turn-${upcomingTurn} flank Dash`;
    detail =
      "Player splitting Strike Pair across outer relays. Red accelerates wing rotations to break double-locks.";
  } else {
    weights = {
      coreControl: isSurge ? 44 : 30,
      empDisrupt: 25,
      flankCounter: 22,
      beaconLock: 25,
      coverUse: 16,
    };
    headline = isSurge
      ? `AI adapted: locking 2x Core window for Turn-${upcomingTurn} Final Surge`
      : `AI calibrated: balanced counter-stance for Turn-${upcomingTurn}`;
    detail =
      "Mixed player telemetry. Maintaining flexible center pressure with opportunistic EMP interrupts.";
  }

  return {
    archetype,
    archetypeLabel: ARCHETYPE_LABELS[archetype],
    headline,
    detail,
    weights,
    confidencePct,
  };
}

function isExposedToBlueEmp(state: MatchState, pos: Coord): boolean {
  const blueUnits = [state.units.B1, state.units.B2];
  for (const enemy of blueUnits) {
    for (const dir of ALL_CARDINAL_DIRS) {
      const { tiles } = traceEmpBeam(
        enemy.pos,
        dir,
        enemy.empRange,
        state.covers
      );
      if (tiles.some((t) => sameCoord(t, pos))) {
        return true;
      }
    }
  }
  return false;
}

function scoreCandidateOrder(
  state: MatchState,
  unitId: UnitId,
  order: UnitOrder,
  weights: AiStrategyWeights,
  reservedDashCoord: Coord | null,
  preferredFlank: BeaconId,
  rng: () => number
): number {
  const unit = state.units[unitId];
  const isSurge = isFinalSurgeTurn(state.turn);
  const jitter = rng() * 0.4;

  if (order.action === "emp") {
    const { tiles, hitCover } = traceEmpBeam(
      unit.pos,
      order.direction,
      unit.empRange,
      state.covers
    );
    const blueTargets = [state.units.B1, state.units.B2].filter((u) =>
      tiles.some((t) => sameCoord(t, u.pos))
    );

    let score = -12 + jitter;

    if (blueTargets.length > 0) {
      score += blueTargets.length * (weights.empDisrupt * 1.45 + 18);
      for (const target of blueTargets) {
        if (manhattanDist(target.pos, state.beacons.core.pos) <= 1) {
          score += weights.coreControl * (isSurge ? 0.9 : 0.55);
        }
        if (
          manhattanDist(target.pos, state.beacons.north.pos) <= 1 ||
          manhattanDist(target.pos, state.beacons.south.pos) <= 1
        ) {
          score += weights.flankCounter * 0.5;
        }
      }
    }

    // Bonus for stripping an active Blue beacon along the line
    for (const bId of ALL_BEACON_IDS) {
      const beacon = state.beacons[bId];
      if (
        beacon.owner === "blue" &&
        tiles.some((t) => sameCoord(t, beacon.pos))
      ) {
        const mult = bId === "core" && isSurge ? 1.8 : 1.0;
        score += (weights.empDisrupt * 0.55 + 12) * mult;
      }
    }

    // Small tactical value in cracking enemy-side cover when no clear shot exists
    if (blueTargets.length === 0 && hitCover !== null && hitCover.pos.col <= 3) {
      score += weights.empDisrupt * 0.2;
    }

    return score;
  }

  if (order.action === "lock") {
    const beacon = state.beacons[order.beaconId];
    const isCore = order.beaconId === "core";
    const surgeBoost = isCore && isSurge ? 1.85 : 1.0;

    if (beacon.owner === "red" && beacon.fortified) {
      return -20 + jitter;
    }

    const basePriority = isCore
      ? weights.coreControl * 1.25
      : weights.flankCounter * 1.05;
    const lockValue =
      beacon.owner === "blue"
        ? (weights.beaconLock * 1.35 + 24) * surgeBoost
        : beacon.owner === null
        ? (weights.beaconLock * 1.2 + 20) * surgeBoost
        : (weights.beaconLock * 0.65 + 8) * surgeBoost;

    const strikerBonus = unit.role === "striker" ? 10 : 0;
    return basePriority + lockValue + strikerBonus + jitter;
  }

  // Dash evaluation
  const target = order.target;
  if (reservedDashCoord !== null && sameCoord(reservedDashCoord, target)) {
    return -100;
  }

  // Determine target beacon urgency based on weights + ownership
  let bestBeaconPull = -Infinity;
  for (const bId of ALL_BEACON_IDS) {
    const beacon = state.beacons[bId];
    const isCore = bId === "core";
    let urgency = isCore ? weights.coreControl : weights.flankCounter;
    if (isCore && isSurge) urgency *= 1.7;
    if (!isCore && bId === preferredFlank) urgency *= 1.22;

    if (beacon.owner === "red" && beacon.fortified) {
      urgency *= 0.25;
    } else if (beacon.owner === "blue") {
      urgency *= 1.3;
    } else if (beacon.owner === null) {
      urgency *= 1.15;
    }

    const dist = manhattanDist(target, beacon.pos);
    const pull = urgency * 1.1 - dist * 14 + (dist <= 1 ? 16 : 0);
    if (pull > bestBeaconPull) {
      bestBeaconPull = pull;
    }
  }

  let score = bestBeaconPull + jitter;

  // Discourage idling unless already contesting a beacon
  if (sameCoord(target, unit.pos)) {
    score -= 6;
  }

  // Cover discipline: penalize tiles exposed to immediate Blue EMP when coverUse weight is high
  if (isExposedToBlueEmp(state, target)) {
    score -= weights.coverUse * 0.65;
  } else {
    score += weights.coverUse * 0.25;
  }

  // Keep slight spacing between teammates to control multiple lanes
  const teammateId: UnitId = unitId === "R1" ? "R2" : "R1";
  const teammatePos = reservedDashCoord ?? state.units[teammateId].pos;
  const spread = manhattanDist(target, teammatePos);
  if (spread === 0) score -= 50;
  else if (spread >= 2 && spread <= 4) score += 6;

  return score;
}

function enumerateUnitOrders(state: MatchState, unitId: UnitId): UnitOrder[] {
  const unit = state.units[unitId];
  const candidates: UnitOrder[] = [];

  for (const bId of getLockableBeacons(unit, state.beacons)) {
    candidates.push({ unitId, action: "lock", beaconId: bId });
  }
  for (const dir of ALL_CARDINAL_DIRS) {
    candidates.push({ unitId, action: "emp", direction: dir });
  }
  for (const tile of getValidDashTargets(state.units, state.covers, unitId)) {
    candidates.push({ unitId, action: "dash", target: tile });
  }

  return candidates;
}

/**
 * Deterministically picks optimal Red Strike Pair orders given current board state
 * and active Adaptive AI strategy weights.
 */
export function chooseAdaptiveAiOrders(state: MatchState): TeamOrders {
  const weights = state.aiReadout.weights;
  const rng = mulberry32(
    (state.seedInt ^ Math.imul(state.turn, 0x9e3779b1)) >>> 0
  );

  const pickBest = (
    unitId: UnitId,
    reservedDashCoord: Coord | null,
    preferredFlank: BeaconId
  ): UnitOrder => {
    const candidates = enumerateUnitOrders(state, unitId);
    let bestOrder = candidates[0];
    let bestScore = -Infinity;

    for (const candidate of candidates) {
      const score = scoreCandidateOrder(
        state,
        unitId,
        candidate,
        weights,
        reservedDashCoord,
        preferredFlank,
        rng
      );
      if (score > bestScore) {
        bestScore = score;
        bestOrder = candidate;
      }
    }
    return bestOrder;
  };

  // Striker R1 prioritizes Core/North depending on archetype; Disruptor R2 covers South/EMP
  const strikerPref: BeaconId =
    state.aiReadout.archetype === "double-lock" ? "north" : "core";
  const disruptorPref: BeaconId =
    state.aiReadout.archetype === "core-rush" ? "core" : "south";

  const strikerOrder = pickBest("R1", null, strikerPref);
  const reservedCoord =
    strikerOrder.action === "dash" ? strikerOrder.target : state.units.R1.pos;
  const disruptorOrder = pickBest("R2", reservedCoord, disruptorPref);

  return {
    striker: strikerOrder,
    disruptor: disruptorOrder,
  };
}
