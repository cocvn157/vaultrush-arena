import {
  ARENA_COLS,
  ARENA_ROWS,
  FINAL_SURGE_START_TURN,
  type BeaconId,
  type BeaconState,
  type CardinalDir,
  type Coord,
  type CoverBlock,
  type MatchState,
  type TeamId,
  type UnitId,
  type UnitOrder,
  type UnitState,
} from "./types";

export const CARDINAL_VECTORS: Readonly<Record<CardinalDir, Coord>> = {
  N: { col: 0, row: -1 },
  E: { col: 1, row: 0 },
  S: { col: 0, row: 1 },
  W: { col: -1, row: 0 },
};

export const ALL_CARDINAL_DIRS: readonly CardinalDir[] = ["N", "E", "S", "W"];
export const ALL_BEACON_IDS: readonly BeaconId[] = ["north", "core", "south"];
export const ALL_UNIT_IDS: readonly UnitId[] = ["B1", "B2", "R1", "R2"];

export function isInsideArena(pos: Coord): boolean {
  return (
    pos.col >= 0 &&
    pos.col < ARENA_COLS &&
    pos.row >= 0 &&
    pos.row < ARENA_ROWS
  );
}

export function sameCoord(a: Coord, b: Coord): boolean {
  return a.col === b.col && a.row === b.row;
}

export function coordKey(pos: Coord): string {
  return `${pos.col},${pos.row}`;
}

export function formatCoordLabel(pos: Coord): string {
  const colLetter = String.fromCharCode(65 + pos.col);
  return `${colLetter}${pos.row + 1}`;
}

export function manhattanDist(a: Coord, b: Coord): number {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
}

export function isFinalSurgeTurn(turn: number): boolean {
  return turn >= FINAL_SURGE_START_TURN;
}

export function getIntactCoverAt(
  covers: readonly CoverBlock[],
  pos: Coord
): CoverBlock | null {
  for (const block of covers) {
    if (block.hp > 0 && sameCoord(block.pos, pos)) {
      return block;
    }
  }
  return null;
}

export function getBeaconAt(
  beacons: Readonly<Record<BeaconId, BeaconState>>,
  pos: Coord
): BeaconState | null {
  for (const id of ALL_BEACON_IDS) {
    if (sameCoord(beacons[id].pos, pos)) {
      return beacons[id];
    }
  }
  return null;
}

/**
 * Returns all valid Dash destination tiles (BFS up to unit.dashRange steps around intact cover).
 * Includes the unit's own current tile as a valid Hold/Stay dash target.
 */
export function getValidDashTargets(
  units: Readonly<Record<UnitId, UnitState>>,
  covers: readonly CoverBlock[],
  unitId: UnitId
): Coord[] {
  const unit = units[unitId];
  const visited = new Map<string, number>();
  const queue: Array<{ pos: Coord; dist: number }> = [
    { pos: unit.pos, dist: 0 },
  ];
  visited.set(coordKey(unit.pos), 0);

  const results: Coord[] = [unit.pos];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.dist >= unit.dashRange) continue;

    for (const dir of ALL_CARDINAL_DIRS) {
      const delta = CARDINAL_VECTORS[dir];
      const next: Coord = {
        col: current.pos.col + delta.col,
        row: current.pos.row + delta.row,
      };
      if (!isInsideArena(next)) continue;
      if (getIntactCoverAt(covers, next) !== null) continue;

      const key = coordKey(next);
      const nextDist = current.dist + 1;
      const existing = visited.get(key);
      if (existing === undefined || nextDist < existing) {
        visited.set(key, nextDist);
        results.push(next);
        queue.push({ pos: next, dist: nextDist });
      }
    }
  }

  return results;
}

/**
 * Computes the exact orthogonal EMP beam tile trace from a unit in a cardinal direction.
 * Stops on the first intact cover tile (including that cover tile as the beam terminus).
 */
export function traceEmpBeam(
  origin: Coord,
  direction: CardinalDir,
  range: number,
  covers: readonly CoverBlock[]
): { tiles: Coord[]; hitCover: CoverBlock | null } {
  const delta = CARDINAL_VECTORS[direction];
  const tiles: Coord[] = [];
  let hitCover: CoverBlock | null = null;

  for (let step = 1; step <= range; step += 1) {
    const next: Coord = {
      col: origin.col + delta.col * step,
      row: origin.row + delta.row * step,
    };
    if (!isInsideArena(next)) break;
    tiles.push(next);
    const cover = getIntactCoverAt(covers, next);
    if (cover !== null) {
      hitCover = cover;
      break;
    }
  }

  return { tiles, hitCover };
}

/**
 * Returns beacons that the given unit can Lock from its current position (Manhattan distance <= 1).
 */
export function getLockableBeacons(
  unit: UnitState,
  beacons: Readonly<Record<BeaconId, BeaconState>>
): BeaconId[] {
  return ALL_BEACON_IDS.filter(
    (id) => manhattanDist(unit.pos, beacons[id].pos) <= 1
  );
}

/**
 * Infers a cardinal direction if target tile is on an orthogonal line from origin.
 */
export function inferCardinalDirection(
  origin: Coord,
  target: Coord
): CardinalDir | null {
  if (sameCoord(origin, target)) return null;
  if (origin.col === target.col) {
    return target.row < origin.row ? "N" : "S";
  }
  if (origin.row === target.row) {
    return target.col > origin.col ? "E" : "W";
  }
  return null;
}

export function getTeamUnitIds(team: TeamId): {
  striker: UnitId;
  disruptor: UnitId;
} {
  return team === "blue"
    ? { striker: "B1", disruptor: "B2" }
    : { striker: "R1", disruptor: "R2" };
}

/**
 * Creates sensible default orders for a team before the human commits their plan:
 * advances toward the nearest unowned beacon or locks an adjacent unfortified beacon.
 */
export function createSuggestedTeamOrders(
  state: MatchState,
  team: TeamId
): { striker: UnitOrder; disruptor: UnitOrder } {
  const ids = getTeamUnitIds(team);
  const enemyTeam: TeamId = team === "blue" ? "red" : "blue";

  const findEnemyEmpDir = (unit: UnitState): CardinalDir | null => {
    for (const dir of ALL_CARDINAL_DIRS) {
      const { tiles } = traceEmpBeam(unit.pos, dir, unit.empRange, state.covers);
      const hitsEnemy = ALL_UNIT_IDS.some((otherId) => {
        const other = state.units[otherId];
        return (
          other.team === enemyTeam &&
          tiles.some((t) => sameCoord(t, other.pos))
        );
      });
      if (hitsEnemy) return dir;
    }
    return null;
  };

  const planForUnit = (
    unitId: UnitId,
    preferBeacon: BeaconId,
    claimedBeacon: BeaconId | null
  ): UnitOrder => {
    const unit = state.units[unitId];
    const lockable = getLockableBeacons(unit, state.beacons);
    const empDir = findEnemyEmpDir(unit);

    // Disruptor prefers firing EMP first if an enemy is lined up (especially if Striker already locks the same beacon)
    if (unit.role === "disruptor" && empDir !== null) {
      return { unitId, action: "emp", direction: empDir };
    }

    // Lock if adjacent to an unclaimed, unowned, or unfortified beacon
    for (const bId of lockable) {
      if (bId === claimedBeacon) continue;
      const b = state.beacons[bId];
      if (b.owner !== team || !b.fortified) {
        return { unitId, action: "lock", beaconId: bId };
      }
    }

    if (empDir !== null) {
      return { unitId, action: "emp", direction: empDir };
    }

    // Otherwise dash closest to preferred beacon (or Core during surge)
    const targetBeaconId: BeaconId =
      isFinalSurgeTurn(state.turn) &&
      state.beacons.core.owner !== team &&
      claimedBeacon !== "core"
        ? "core"
        : preferBeacon;
    const goalPos = state.beacons[targetBeaconId].pos;
    const validTargets = getValidDashTargets(state.units, state.covers, unitId);
    let bestTarget = unit.pos;
    let bestScore = -Infinity;

    for (const tile of validTargets) {
      const occupiedByTeammate = ALL_UNIT_IDS.some(
        (id) =>
          id !== unitId &&
          state.units[id].team === team &&
          sameCoord(state.units[id].pos, tile)
      );
      const dist = manhattanDist(tile, goalPos);
      const score =
        -dist * 10 -
        (occupiedByTeammate ? 8 : 0) +
        (sameCoord(tile, unit.pos) ? -1 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestTarget = tile;
      }
    }

    return { unitId, action: "dash", target: bestTarget };
  };

  const strikerOrder = planForUnit(ids.striker, "core", null);
  const claimedBeacon =
    strikerOrder.action === "lock" ? strikerOrder.beaconId : null;
  const disruptorOrder = planForUnit(
    ids.disruptor,
    state.beacons.south.owner !== team ? "south" : "north",
    claimedBeacon
  );

  return {
    striker: strikerOrder,
    disruptor: disruptorOrder,
  };
}
