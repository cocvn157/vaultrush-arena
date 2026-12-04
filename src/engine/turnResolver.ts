import { chooseAdaptiveAiOrders, classifyPlayerTelemetry } from "./aiProfiler";
import { serializeSnapshotForDigest } from "./boardFactory";
import { fnv1a32Hex } from "./prng";
import {
  ALL_BEACON_IDS,
  ALL_UNIT_IDS,
  coordKey,
  formatCoordLabel,
  getIntactCoverAt,
  getValidDashTargets,
  isFinalSurgeTurn,
  manhattanDist,
  sameCoord,
  traceEmpBeam,
} from "./rules";
import {
  BEACON_BASE_POINTS,
  CAPTURE_BONUS_POINTS,
  CORE_SURGE_MULTIPLIER,
  EMP_STUN_BONUS_POINTS,
  type BeaconId,
  type BeaconState,
  type BoardSnapshot,
  type Coord,
  type CoverBlock,
  type EmpBeamVisual,
  type MatchState,
  type PlayerTelemetry,
  type TeamId,
  type TeamOrders,
  type TurnEvent,
  type TurnOrders,
  type TurnRecord,
  type UnitId,
  type UnitOrder,
  type UnitState,
} from "./types";

function getOrderMap(orders: TurnOrders): Record<UnitId, UnitOrder> {
  return {
    B1: orders.blue.striker,
    B2: orders.blue.disruptor,
    R1: orders.red.striker,
    R2: orders.red.disruptor,
  };
}

function serializeOrder(order: UnitOrder): string {
  if (order.action === "dash") {
    return `${order.unitId}:D:${order.target.col},${order.target.row}`;
  }
  if (order.action === "emp") {
    return `${order.unitId}:E:${order.direction}`;
  }
  return `${order.unitId}:L:${order.beaconId}`;
}

/**
 * Pure simultaneous turn resolution following strict deterministic priority:
 * Phase 1: EMP Pulse -> Phase 2: Dash (with collision bounce) -> Phase 3: Beacon Lock -> Phase 4: Scoring & Final Surge.
 */
export function resolveTurn(state: MatchState, orders: TurnOrders): MatchState {
  if (state.status === "completed") {
    return state;
  }

  const currentTurn = state.turn;
  const isSurge = isFinalSurgeTurn(currentTurn);
  const orderMap = getOrderMap(orders);

  const units: Record<UnitId, UnitState> = {
    B1: { ...state.units.B1, pos: { ...state.units.B1.pos }, stunnedLastTurn: false },
    B2: { ...state.units.B2, pos: { ...state.units.B2.pos }, stunnedLastTurn: false },
    R1: { ...state.units.R1, pos: { ...state.units.R1.pos }, stunnedLastTurn: false },
    R2: { ...state.units.R2, pos: { ...state.units.R2.pos }, stunnedLastTurn: false },
  };

  const beacons: Record<BeaconId, BeaconState> = {
    north: { ...state.beacons.north },
    core: { ...state.beacons.core },
    south: { ...state.beacons.south },
  };

  const covers: CoverBlock[] = state.covers.map((c) => ({ ...c, pos: { ...c.pos } }));
  const scoreBefore = { blue: state.scores.blue, red: state.scores.red };
  const scores = { blue: state.scores.blue, red: state.scores.red };

  const events: TurnEvent[] = [];
  const beams: EmpBeamVisual[] = [];
  const stunnedThisTurn = new Set<UnitId>();

  // Snapshot cover state at start of Phase 1 so simultaneous EMP pulses trace symmetrically
  const coversAtEmpStart = covers.map((c) => ({ ...c }));
  const coverDamageCount = new Map<string, number>();

  // =========================================================================
  // PHASE 1: EMP PULSE (Priority 1 — simultaneous)
  // =========================================================================
  let blueStunsLanded = 0;
  let blueStunsTaken = 0;

  for (const unitId of ALL_UNIT_IDS) {
    const order = orderMap[unitId];
    if (order.action !== "emp") continue;

    const shooter = units[unitId];
    const { tiles, hitCover } = traceEmpBeam(
      shooter.pos,
      order.direction,
      shooter.empRange,
      coversAtEmpStart
    );

    const hitUnits: UnitId[] = [];
    let strippedBeaconId: BeaconId | null = null;

    events.push({
      phase: 1,
      kind: "emp-fire",
      team: shooter.team,
      unitId,
      summary: `${shooter.callsign} fired EMP Pulse ${order.direction}`,
    });

    if (hitCover !== null) {
      coverDamageCount.set(
        hitCover.id,
        (coverDamageCount.get(hitCover.id) ?? 0) + 1
      );
    }

    // Stun any enemy units on beam tiles
    for (const targetId of ALL_UNIT_IDS) {
      const target = units[targetId];
      if (target.team === shooter.team) continue;
      if (tiles.some((t) => sameCoord(t, target.pos))) {
        hitUnits.push(targetId);
        if (!stunnedThisTurn.has(targetId)) {
          stunnedThisTurn.add(targetId);
          scores[shooter.team] += EMP_STUN_BONUS_POINTS;
          if (shooter.team === "blue") blueStunsLanded += 1;
          else blueStunsTaken += 1;
          events.push({
            phase: 1,
            kind: "emp-stun",
            team: shooter.team,
            unitId,
            targetUnitId: targetId,
            points: EMP_STUN_BONUS_POINTS,
            summary: `${shooter.callsign} EMP stunned ${target.callsign} (+${EMP_STUN_BONUS_POINTS})`,
          });
        }
      }
    }

    // Strip enemy beacon charge/fortification on beam
    for (const bId of ALL_BEACON_IDS) {
      const beacon = beacons[bId];
      if (
        beacon.owner !== null &&
        beacon.owner !== shooter.team &&
        tiles.some((t) => sameCoord(t, beacon.pos))
      ) {
        strippedBeaconId = bId;
        if (beacon.fortified) {
          beacons[bId] = { ...beacon, fortified: false };
          events.push({
            phase: 1,
            kind: "beacon-stripped",
            team: shooter.team,
            unitId,
            beaconId: bId,
            summary: `${shooter.callsign} stripped fortification on ${beacon.label} beacon`,
          });
        } else {
          // Unfortified enemy beacon hit directly by EMP flips to neutral
          beacons[bId] = { ...beacon, owner: null, fortified: false };
          events.push({
            phase: 1,
            kind: "beacon-stripped",
            team: shooter.team,
            unitId,
            beaconId: bId,
            summary: `${shooter.callsign} neutralized ${beacon.label} beacon via EMP`,
          });
        }
      }
    }

    beams.push({
      unitId,
      team: shooter.team,
      origin: { ...shooter.pos },
      direction: order.direction,
      tiles,
      hitUnits,
      hitCoverId: hitCover ? hitCover.id : null,
      strippedBeaconId,
    });
  }

  // Apply accumulated cover damage after simultaneous EMP traces
  for (let i = 0; i < covers.length; i += 1) {
    const dmg = coverDamageCount.get(covers[i].id) ?? 0;
    if (dmg > 0 && covers[i].hp > 0) {
      const nextHp = Math.max(0, covers[i].hp - dmg);
      covers[i] = { ...covers[i], hp: nextHp };
      if (nextHp === 0) {
        events.push({
          phase: 1,
          kind: "cover-destroyed",
          team: null,
          summary: `Cover block ${covers[i].id} at ${formatCoordLabel(covers[i].pos)} shattered`,
        });
      } else {
        events.push({
          phase: 1,
          kind: "cover-damaged",
          team: null,
          summary: `Cover block ${covers[i].id} at ${formatCoordLabel(covers[i].pos)} cracked (${nextHp}/${covers[i].maxHp} HP)`,
        });
      }
    }
  }

  // Mark stunned flag on units
  for (const id of stunnedThisTurn) {
    units[id] = { ...units[id], stunnedLastTurn: true };
  }

  // =========================================================================
  // PHASE 2: DASH MOVEMENT (Priority 2 — simultaneous with collision bounce)
  // =========================================================================
  const desiredPos: Record<UnitId, Coord> = {
    B1: { ...units.B1.pos },
    B2: { ...units.B2.pos },
    R1: { ...units.R1.pos },
    R2: { ...units.R2.pos },
  };
  const wantsToMove = new Set<UnitId>();

  for (const unitId of ALL_UNIT_IDS) {
    const order = orderMap[unitId];
    if (order.action !== "dash") continue;

    if (stunnedThisTurn.has(unitId)) {
      events.push({
        phase: 2,
        kind: "action-canceled",
        team: units[unitId].team,
        unitId,
        summary: `${units[unitId].callsign} Dash canceled by EMP stun`,
      });
      continue;
    }

    const validTargets = getValidDashTargets(units, covers, unitId);
    const isValid =
      validTargets.some((t) => sameCoord(t, order.target)) &&
      getIntactCoverAt(covers, order.target) === null;

    if (!isValid) {
      events.push({
        phase: 2,
        kind: "dash-blocked",
        team: units[unitId].team,
        unitId,
        summary: `${units[unitId].callsign} Dash to ${formatCoordLabel(order.target)} blocked`,
      });
      continue;
    }

    if (!sameCoord(order.target, units[unitId].pos)) {
      desiredPos[unitId] = { ...order.target };
      wantsToMove.add(unitId);
    }
  }

  // Resolve simultaneous collisions iteratively until every unit has a unique tile
  const bounced = new Set<UnitId>();
  let resolving = true;
  let guard = 0;

  while (resolving && guard < 8) {
    resolving = false;
    guard += 1;

    // 1. Head-on swap collisions (A -> B and B -> A)
    for (let i = 0; i < ALL_UNIT_IDS.length; i += 1) {
      for (let j = i + 1; j < ALL_UNIT_IDS.length; j += 1) {
        const uA = ALL_UNIT_IDS[i];
        const uB = ALL_UNIT_IDS[j];
        if (
          wantsToMove.has(uA) &&
          wantsToMove.has(uB) &&
          sameCoord(desiredPos[uA], units[uB].pos) &&
          sameCoord(desiredPos[uB], units[uA].pos)
        ) {
          desiredPos[uA] = { ...units[uA].pos };
          desiredPos[uB] = { ...units[uB].pos };
          wantsToMove.delete(uA);
          wantsToMove.delete(uB);
          bounced.add(uA);
          bounced.add(uB);
          resolving = true;
        }
      }
    }

    // 2. Duplicate destination tile collisions (including dashing into stationary unit)
    const buckets = new Map<string, UnitId[]>();
    for (const id of ALL_UNIT_IDS) {
      const key = coordKey(desiredPos[id]);
      const list = buckets.get(key) ?? [];
      list.push(id);
      buckets.set(key, list);
    }

    for (const [, occupants] of buckets) {
      if (occupants.length <= 1) continue;
      // Bounce any moving units attempting to enter a contested/occupied tile
      for (const id of occupants) {
        if (wantsToMove.has(id)) {
          desiredPos[id] = { ...units[id].pos };
          wantsToMove.delete(id);
          bounced.add(id);
          resolving = true;
        }
      }
    }
  }

  for (const unitId of ALL_UNIT_IDS) {
    if (bounced.has(unitId)) {
      events.push({
        phase: 2,
        kind: "collision-bounce",
        team: units[unitId].team,
        unitId,
        summary: `${units[unitId].callsign} bounced back from tile collision`,
      });
    } else if (!sameCoord(desiredPos[unitId], units[unitId].pos)) {
      const fromLabel = formatCoordLabel(units[unitId].pos);
      const toLabel = formatCoordLabel(desiredPos[unitId]);
      units[unitId] = { ...units[unitId], pos: desiredPos[unitId] };
      events.push({
        phase: 2,
        kind: "dash-move",
        team: units[unitId].team,
        unitId,
        summary: `${units[unitId].callsign} dashed ${fromLabel} -> ${toLabel}`,
      });
    }
  }

  // =========================================================================
  // PHASE 3: BEACON LOCK (Priority 3 — simultaneous power comparison)
  // =========================================================================
  const lockPower: Record<BeaconId, { blue: number; red: number }> = {
    north: { blue: 0, red: 0 },
    core: { blue: 0, red: 0 },
    south: { blue: 0, red: 0 },
  };

  for (const unitId of ALL_UNIT_IDS) {
    const order = orderMap[unitId];
    if (order.action !== "lock") continue;

    const unit = units[unitId];
    if (stunnedThisTurn.has(unitId)) {
      events.push({
        phase: 3,
        kind: "action-canceled",
        team: unit.team,
        unitId,
        beaconId: order.beaconId,
        summary: `${unit.callsign} Beacon Lock canceled by EMP stun`,
      });
      continue;
    }

    const beacon = beacons[order.beaconId];
    if (manhattanDist(unit.pos, beacon.pos) <= 1) {
      lockPower[order.beaconId][unit.team] += unit.lockPower;
    }
  }

  for (const bId of ALL_BEACON_IDS) {
    const { blue: bPow, red: rPow } = lockPower[bId];
    if (bPow === 0 && rPow === 0) continue;

    const beacon = beacons[bId];
    if (bPow === rPow) {
      beacons[bId] = { ...beacon, fortified: false };
      events.push({
        phase: 3,
        kind: "beacon-contested",
        team: null,
        beaconId: bId,
        summary: `${beacon.label} beacon contested (${bPow} vs ${rPow}) — fortification cleared`,
      });
      continue;
    }

    const winnerTeam: TeamId = bPow > rPow ? "blue" : "red";
    const netPower = Math.abs(bPow - rPow);
    const previousOwner = beacon.owner;

    if (previousOwner !== null && previousOwner !== winnerTeam && beacon.fortified && netPower < 2) {
      // Single disruptor breaks fortification on enemy fortified beacon first
      beacons[bId] = { ...beacon, fortified: false };
      events.push({
        phase: 3,
        kind: "beacon-stripped",
        team: winnerTeam,
        beaconId: bId,
        summary: `${winnerTeam === "blue" ? "Blue" : "Red"} breached ${beacon.label} fortification`,
      });
    } else {
      const shouldFortify = previousOwner === winnerTeam || netPower >= 2;
      beacons[bId] = {
        ...beacon,
        owner: winnerTeam,
        fortified: shouldFortify,
      };
      const flipped = previousOwner !== winnerTeam;
      const bonus = flipped ? CAPTURE_BONUS_POINTS : 0;
      if (bonus > 0) {
        scores[winnerTeam] += bonus;
      }
      events.push({
        phase: 3,
        kind: "beacon-locked",
        team: winnerTeam,
        beaconId: bId,
        points: bonus,
        summary: `${winnerTeam === "blue" ? "Blue" : "Red"} ${
          shouldFortify ? "locked & fortified" : "captured"
        } ${beacon.label} beacon${bonus > 0 ? ` (+${bonus})` : ""}`,
      });
    }
  }

  // =========================================================================
  // PHASE 4: BEACON SCORING & FINAL SURGE (2x Core on Turns 9..12)
  // =========================================================================
  for (const bId of ALL_BEACON_IDS) {
    const beacon = beacons[bId];
    if (beacon.owner === null) continue;

    const pts =
      bId === "core" && isSurge
        ? BEACON_BASE_POINTS * CORE_SURGE_MULTIPLIER
        : BEACON_BASE_POINTS;
    scores[beacon.owner] += pts;
    events.push({
      phase: 4,
      kind: "beacon-score",
      team: beacon.owner,
      beaconId: bId,
      points: pts,
      summary: `${beacon.owner === "blue" ? "Blue" : "Red"} held ${beacon.label}${
        bId === "core" && isSurge ? " (Surge 2x)" : ""
      } +${pts}`,
    });
  }

  // =========================================================================
  // PHASE 5: TELEMETRY, ADAPTIVE AI UPDATE, SNAPSHOT & DIGEST
  // =========================================================================
  const scoreDelta = {
    blue: scores.blue - scoreBefore.blue,
    red: scores.red - scoreBefore.red,
  };

  const blueOrders = [orders.blue.striker, orders.blue.disruptor];
  let corePushInc = 0;
  let flankMoveInc = 0;
  let empFireInc = 0;
  let lockInc = 0;

  for (const ord of blueOrders) {
    if (ord.action === "emp") {
      empFireInc += 1;
    } else if (ord.action === "lock") {
      lockInc += 1;
      if (ord.beaconId === "core") corePushInc += 1;
    } else if (ord.action === "dash") {
      if (manhattanDist(ord.target, beacons.core.pos) <= 1) {
        corePushInc += 1;
      } else if (ord.target.row === 0 || ord.target.row === 4) {
        flankMoveInc += 1;
      }
    }
  }

  const isDoubleLockTurn =
    orders.blue.striker.action === "lock" &&
    orders.blue.disruptor.action === "lock" &&
    orders.blue.striker.beaconId !== orders.blue.disruptor.beaconId;

  const nextTelemetry: PlayerTelemetry = {
    turnsObserved: state.playerTelemetry.turnsObserved + 1,
    corePushCount: state.playerTelemetry.corePushCount + corePushInc,
    flankMoveCount: state.playerTelemetry.flankMoveCount + flankMoveInc,
    empFireCount: state.playerTelemetry.empFireCount + empFireInc,
    empStunCount: state.playerTelemetry.empStunCount + blueStunsLanded,
    lockActionCount: state.playerTelemetry.lockActionCount + lockInc,
    doubleLockTurns:
      state.playerTelemetry.doubleLockTurns + (isDoubleLockTurn ? 1 : 0),
    stunTakenCount: state.playerTelemetry.stunTakenCount + blueStunsTaken,
    coreHoldTurns:
      state.playerTelemetry.coreHoldTurns +
      (beacons.core.owner === "blue" ? 1 : 0),
    flankHoldTurns:
      state.playerTelemetry.flankHoldTurns +
      (beacons.north.owner === "blue" ? 1 : 0) +
      (beacons.south.owner === "blue" ? 1 : 0),
    surgeBluePoints:
      state.playerTelemetry.surgeBluePoints + (isSurge ? scoreDelta.blue : 0),
    surgeRedPoints:
      state.playerTelemetry.surgeRedPoints + (isSurge ? scoreDelta.red : 0),
  };

  const completed = currentTurn >= state.maxTurns;
  const nextTurn = completed ? state.maxTurns : currentTurn + 1;
  const nextAiReadout = classifyPlayerTelemetry(nextTelemetry, nextTurn);

  const snapshotAfter: BoardSnapshot = {
    units,
    beacons,
    covers,
    scores: { ...scores },
  };

  const orderSignature = [
    serializeOrder(orders.blue.striker),
    serializeOrder(orders.blue.disruptor),
    serializeOrder(orders.red.striker),
    serializeOrder(orders.red.disruptor),
  ].join(";");

  const turnDigestHex = fnv1a32Hex(
    `${state.replayDigestHex}|T${currentTurn}|${orderSignature}|${serializeSnapshotForDigest(
      snapshotAfter
    )}`
  );

  const record: TurnRecord = {
    turn: currentTurn,
    isFinalSurge: isSurge,
    orders,
    beams,
    events,
    scoreBefore,
    scoreAfter: { ...scores },
    scoreDelta,
    snapshotAfter,
    aiReadout: nextAiReadout,
    turnDigestHex,
  };

  let winner: TeamId | "draw" | null = null;
  if (completed) {
    winner =
      scores.blue > scores.red
        ? "blue"
        : scores.red > scores.blue
        ? "red"
        : "draw";
  }

  return {
    ...state,
    turn: nextTurn,
    status: completed ? "completed" : "playing",
    winner,
    units,
    beacons,
    covers,
    scores,
    history: [...state.history, record],
    playerTelemetry: nextTelemetry,
    aiReadout: nextAiReadout,
    replayDigestHex: turnDigestHex,
  };
}

/**
 * Convenience helper for single-player modes (`booth-ai`, `daily-seed`):
 * generates deterministic Adaptive AI orders for Red and resolves the turn.
 */
export function commitHumanTurn(
  state: MatchState,
  blueOrders: TeamOrders
): MatchState {
  const redOrders = chooseAdaptiveAiOrders(state);
  return resolveTurn(state, { blue: blueOrders, red: redOrders });
}
