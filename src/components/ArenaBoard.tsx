import { useState } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";
import {
  ALL_BEACON_IDS,
  ALL_UNIT_IDS,
  ARENA_COLS,
  ARENA_ROWS,
  coordKey,
  formatCoordLabel,
  getIntactCoverAt,
  getLockableBeacons,
  getValidDashTargets,
  inferCardinalDirection,
  isFinalSurgeTurn,
  sameCoord,
  traceEmpBeam,
  type ActionType,
  type BeaconId,
  type BoardSnapshot,
  type CardinalDir,
  type Coord,
  type EmpBeamVisual,
  type TeamId,
  type TeamOrders,
  type TurnRecord,
  type UnitId,
  type UnitOrder,
} from "../engine";

interface ArenaBoardProps {
  snapshot: BoardSnapshot;
  activeTurn: number;
  maxTurns: number;
  history: readonly TurnRecord[];
  viewingReplayTurn: number | null;
  replayPlaying: boolean;
  isInteractive: boolean;
  planningTeam: TeamId;
  selectedUnitId: UnitId;
  selectedAction: ActionType;
  plannedOrders: TeamOrders;
  lastBeams: readonly EmpBeamVisual[];
  lastTurnNumber: number | null;
  onSelectUnit: (unitId: UnitId) => void;
  onTileClick: (coord: Coord) => void;
  onSelectReplayTurn: (turn: number | null) => void;
  onToggleReplayPlay: () => void;
}

const TILE_W = 98;
const TILE_H = 74;
const PAD_X = 40;
const PAD_Y = 28;
const BOARD_W = PAD_X * 2 + ARENA_COLS * TILE_W; // 766
const BOARD_H = PAD_Y * 2 + ARENA_ROWS * TILE_H; // 426

function tileCenter(pos: Coord): { x: number; y: number } {
  return {
    x: PAD_X + pos.col * TILE_W + TILE_W / 2,
    y: PAD_Y + pos.row * TILE_H + TILE_H / 2,
  };
}

function tileRect(pos: Coord): { x: number; y: number } {
  return {
    x: PAD_X + pos.col * TILE_W,
    y: PAD_Y + pos.row * TILE_H,
  };
}

export function ArenaBoard({
  snapshot,
  activeTurn,
  maxTurns,
  history,
  viewingReplayTurn,
  replayPlaying,
  isInteractive,
  planningTeam,
  selectedUnitId,
  selectedAction,
  plannedOrders,
  lastBeams,
  lastTurnNumber,
  onSelectUnit,
  onTileClick,
  onSelectReplayTurn,
  onToggleReplayPlay,
}: ArenaBoardProps) {
  const [hoverCoord, setHoverCoord] = useState<Coord | null>(null);

  const displayTurn = viewingReplayTurn ?? activeTurn;
  const surgeActive = displayTurn >= 9 && isFinalSurgeTurn(displayTurn);
  const selectedUnit = snapshot.units[selectedUnitId];

  const validDashSet = new Set<string>(
    isInteractive && selectedAction === "dash"
      ? getValidDashTargets(snapshot.units, snapshot.covers, selectedUnitId).map(
          coordKey
        )
      : []
  );

  const lockableBeacons = new Set<BeaconId>(
    isInteractive && selectedAction === "lock"
      ? getLockableBeacons(selectedUnit, snapshot.beacons)
      : []
  );

  // Compute hovered EMP preview tiles when EMP action is selected
  let previewEmpTiles: Coord[] = [];
  let previewEmpDir: CardinalDir | null = null;
  if (isInteractive && selectedAction === "emp" && hoverCoord) {
    previewEmpDir = inferCardinalDirection(selectedUnit.pos, hoverCoord);
    if (previewEmpDir) {
      previewEmpTiles = traceEmpBeam(
        selectedUnit.pos,
        previewEmpDir,
        selectedUnit.empRange,
        snapshot.covers
      ).tiles;
    }
  }
  const previewEmpSet = new Set(previewEmpTiles.map(coordKey));

  // Determine planned orders to visualize on board
  const activeOrders: UnitOrder[] = isInteractive
    ? [plannedOrders.striker, plannedOrders.disruptor]
    : [];

  // Active turn beams (either from replay record or last resolved turn)
  const visibleBeams: readonly EmpBeamVisual[] =
    viewingReplayTurn !== null
      ? viewingReplayTurn > 0
        ? history[viewingReplayTurn - 1]?.beams ?? []
        : []
      : lastBeams;

  const maxScrubTurn = history.length;
  const currentScrubValue =
    viewingReplayTurn !== null ? viewingReplayTurn : maxScrubTurn;

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-100/[0.08] bg-[#141D2B] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-medium text-[#F1F5F9]">
            7×5 Tactical Relay Grid
          </span>
          <span className="font-mono text-[12px] text-[#64748B]">
            Priority: 1 EMP · 2 Dash · 3 Lock
          </span>
        </div>
        <div className="flex items-center gap-3 text-[12px] text-[#94A3B8]">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#14B8A6]" />
            EMP line
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
            Relay lock
          </span>
          {viewingReplayTurn !== null && (
            <button
              type="button"
              onClick={() => onSelectReplayTurn(null)}
              className="rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-2 py-0.5 text-[11px] font-medium text-[#38BDF8] transition-colors duration-150 hover:bg-[#38BDF8]/20"
            >
              Return to live
            </button>
          )}
        </div>
      </div>

      {/* Main SVG Tactical Arena */}
      <div className="relative overflow-hidden rounded-xl border border-slate-100/[0.08] bg-[#0B1019]">
        <svg
          viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
          className="block h-auto w-full select-none"
          role="img"
          aria-label="VaultRush Arena 7 by 5 tactical grid"
          onMouseLeave={() => setHoverCoord(null)}
        >
          {/* Coordinate Labels: Columns A..G */}
          {Array.from({ length: ARENA_COLS }).map((_, col) => (
            <text
              key={`col-${col}`}
              x={PAD_X + col * TILE_W + TILE_W / 2}
              y={18}
              textAnchor="middle"
              fill={col === 3 ? "#F59E0B" : "#64748B"}
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
              fontWeight="500"
            >
              {String.fromCharCode(65 + col)}
            </text>
          ))}

          {/* Coordinate Labels: Rows 1..5 */}
          {Array.from({ length: ARENA_ROWS }).map((_, row) => (
            <text
              key={`row-${row}`}
              x={18}
              y={PAD_Y + row * TILE_H + TILE_H / 2 + 4}
              textAnchor="middle"
              fill="#64748B"
              fontSize="11"
              fontFamily="IBM Plex Mono, monospace"
              fontWeight="500"
            >
              {row + 1}
            </text>
          ))}

          {/* Center Spine Guide (Column D) */}
          <rect
            x={PAD_X + 3 * TILE_W + 2}
            y={PAD_Y + 2}
            width={TILE_W - 4}
            height={ARENA_ROWS * TILE_H - 4}
            rx="10"
            fill={surgeActive ? "rgba(245, 158, 11, 0.06)" : "rgba(56, 189, 248, 0.03)"}
            stroke={surgeActive ? "rgba(245, 158, 11, 0.25)" : "rgba(148, 163, 184, 0.12)"}
            strokeDasharray="4 4"
            strokeWidth="1"
          />

          {/* 7x5 Tiles */}
          {Array.from({ length: ARENA_ROWS }).map((_, row) =>
            Array.from({ length: ARENA_COLS }).map((__, col) => {
              const coord = { col, row };
              const key = coordKey(coord);
              const rect = tileRect(coord);
              const isDashValid = validDashSet.has(key);
              const isEmpPreview = previewEmpSet.has(key);
              const isHovered = hoverCoord !== null && sameCoord(hoverCoord, coord);
              const cover = getIntactCoverAt(snapshot.covers, coord);
              const beaconHere = ALL_BEACON_IDS.find((id) =>
                sameCoord(snapshot.beacons[id].pos, coord)
              );
              const isLockableTile =
                beaconHere !== undefined && lockableBeacons.has(beaconHere);

              let fill = "#111826";
              if (col === 3) fill = "#131C2C";
              if (isDashValid) {
                fill = isHovered ? "#1D3550" : "#162940";
              }
              if (isEmpPreview) {
                fill = "rgba(20, 184, 166, 0.22)";
              }
              if (isLockableTile) {
                fill = isHovered
                  ? "rgba(245, 158, 11, 0.26)"
                  : "rgba(245, 158, 11, 0.14)";
              }

              let stroke = "rgba(241, 245, 249, 0.07)";
              if (isDashValid) {
                stroke = isHovered
                  ? "#38BDF8"
                  : "rgba(56, 189, 248, 0.36)";
              } else if (isEmpPreview) {
                stroke = "#14B8A6";
              } else if (isLockableTile) {
                stroke = "#F59E0B";
              }

              return (
                <g
                  key={key}
                  data-tile={formatCoordLabel(coord)}
                  onMouseEnter={() => setHoverCoord(coord)}
                  onClick={() => {
                    if (!isInteractive) return;
                    onTileClick(coord);
                  }}
                  style={{
                    cursor:
                      isInteractive && cover === null ? "pointer" : "default",
                  }}
                >
                  <rect
                    x={rect.x + 4}
                    y={rect.y + 4}
                    width={TILE_W - 8}
                    height={TILE_H - 8}
                    rx="10"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isHovered && isInteractive ? 1.75 : 1}
                  />
                  {/* Quiet tile coordinate micro-tag (hidden under intact cover) */}
                  {cover === null && (
                    <text
                      x={rect.x + 11}
                      y={rect.y + 16}
                      fill="rgba(148, 163, 184, 0.35)"
                      fontSize="9"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {formatCoordLabel(coord)}
                    </text>
                  )}
                </g>
              );
            })
          )}

          {/* Destructible Cover Blocks */}
          {snapshot.covers.map((block) => {
            const rect = tileRect(block.pos);
            if (block.hp <= 0) {
              // Shattered debris marks
              return (
                <g key={block.id} pointerEvents="none" opacity="0.45">
                  <path
                    d={`M ${rect.x + 28} ${rect.y + 32} L ${rect.x + 44} ${rect.y + 46} M ${rect.x + 64} ${rect.y + 34} L ${rect.x + 50} ${rect.y + 56}`}
                    stroke="#64748B"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                  />
                  <text
                    x={rect.x + TILE_W / 2}
                    y={rect.y + TILE_H - 14}
                    textAnchor="middle"
                    fill="#64748B"
                    fontSize="9.5"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    Cleared
                  </text>
                </g>
              );
            }

            const cracked = block.hp === 1;
            return (
              <g key={block.id} pointerEvents="none">
                <rect
                  x={rect.x + 12}
                  y={rect.y + 11}
                  width={TILE_W - 24}
                  height={TILE_H - 22}
                  rx="8"
                  fill={cracked ? "#1E2634" : "#253247"}
                  stroke={cracked ? "#F59E0B" : "#475569"}
                  strokeWidth="1.5"
                />
                {cracked && (
                  <path
                    d={`M ${rect.x + 24} ${rect.y + 20} L ${rect.x + 48} ${rect.y + 37} L ${rect.x + 70} ${rect.y + 52}`}
                    stroke="#F59E0B"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    fill="none"
                  />
                )}
                {/* Armor HP notches */}
                <rect
                  x={rect.x + 28}
                  y={rect.y + TILE_H - 22}
                  width="18"
                  height="4"
                  rx="2"
                  fill={block.hp >= 1 ? "#94A3B8" : "#1E293B"}
                />
                <rect
                  x={rect.x + 52}
                  y={rect.y + TILE_H - 22}
                  width="18"
                  height="4"
                  rx="2"
                  fill={block.hp >= 2 ? "#94A3B8" : "#1E293B"}
                />
                <text
                  x={rect.x + TILE_W / 2}
                  y={rect.y + 34}
                  textAnchor="middle"
                  fill="#CBD5E1"
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="500"
                >
                  Cover {block.hp}/{block.maxHp}
                </text>
              </g>
            );
          })}

          {/* 3 Relay Beacons (North, Core, South) */}
          {ALL_BEACON_IDS.map((bId) => {
            const beacon = snapshot.beacons[bId];
            const center = tileCenter(beacon.pos);
            const isCore = bId === "core";
            const ownerColor =
              beacon.owner === "blue"
                ? "#38BDF8"
                : beacon.owner === "red"
                ? "#F43F5E"
                : "#64748B";
            const ownerTint =
              beacon.owner === "blue"
                ? "rgba(56, 189, 248, 0.14)"
                : beacon.owner === "red"
                ? "rgba(244, 63, 94, 0.14)"
                : "rgba(100, 116, 139, 0.10)";

            return (
              <g key={bId} pointerEvents="none" className="vr-ring-settle">
                {/* Outer fortification ring */}
                <circle
                  cx={center.x}
                  cy={center.y}
                  r={isCore ? 29 : 25}
                  fill={ownerTint}
                  stroke={ownerColor}
                  strokeWidth={beacon.fortified ? 2.5 : 1.5}
                  strokeDasharray={beacon.fortified ? undefined : "5 4"}
                />
                {/* Inner signal node */}
                <circle
                  cx={center.x}
                  cy={center.y}
                  r={isCore ? 20 : 16}
                  fill="none"
                  stroke={isCore && surgeActive ? "#F59E0B" : ownerColor}
                  strokeOpacity="0.45"
                  strokeWidth="1.25"
                />
                <text
                  x={center.x}
                  y={center.y - 2}
                  textAnchor="middle"
                  fill={beacon.owner ? "#F1F5F9" : "#CBD5E1"}
                  fontSize="10.5"
                  fontWeight="600"
                >
                  {beacon.label}
                </text>
                <text
                  x={center.x}
                  y={center.y + 11}
                  textAnchor="middle"
                  fill={
                    isCore && surgeActive
                      ? "#F59E0B"
                      : beacon.owner
                      ? ownerColor
                      : "#94A3B8"
                  }
                  fontSize="9.5"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="500"
                >
                  {isCore
                    ? surgeActive
                      ? "+40 (2x)"
                      : "+20 / 2x"
                    : beacon.fortified
                    ? "Locked"
                    : "+20"}
                </text>
              </g>
            );
          })}

          {/* Last Resolved EMP Beams */}
          {visibleBeams.map((beam, idx) => {
            if (beam.tiles.length === 0) return null;
            const start = tileCenter(beam.origin);
            const end = tileCenter(beam.tiles[beam.tiles.length - 1]);
            return (
              <g
                key={`${lastTurnNumber ?? "r"}-${beam.unitId}-${idx}`}
                pointerEvents="none"
                className="vr-beam-enter"
              >
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke="#14B8A6"
                  strokeWidth="8"
                  strokeOpacity="0.24"
                  strokeLinecap="round"
                />
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke="#2DD4BF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx={end.x} cy={end.y} r="5" fill="#14B8A6" />
              </g>
            );
          })}

          {/* Staged Order Visualizations (Dash vectors, EMP lines, Lock rings) */}
          {activeOrders.map((ord) => {
            const unit = snapshot.units[ord.unitId];
            const from = tileCenter(unit.pos);
            const teamStroke = unit.team === "blue" ? "#38BDF8" : "#F43F5E";

            if (ord.action === "dash" && !sameCoord(ord.target, unit.pos)) {
              const to = tileCenter(ord.target);
              return (
                <g key={`plan-${ord.unitId}`} pointerEvents="none">
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={teamStroke}
                    strokeWidth="2"
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                  />
                  <circle
                    cx={to.x}
                    cy={to.y}
                    r="6"
                    fill="#0D131D"
                    stroke={teamStroke}
                    strokeWidth="2"
                  />
                </g>
              );
            }

            if (ord.action === "emp") {
              const { tiles } = traceEmpBeam(
                unit.pos,
                ord.direction,
                unit.empRange,
                snapshot.covers
              );
              if (tiles.length === 0) return null;
              const to = tileCenter(tiles[tiles.length - 1]);
              return (
                <g key={`plan-${ord.unitId}`} pointerEvents="none">
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke="#14B8A6"
                    strokeWidth="2.25"
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                  />
                  <circle
                    cx={to.x}
                    cy={to.y}
                    r="5"
                    fill="#0D131D"
                    stroke="#14B8A6"
                    strokeWidth="2"
                  />
                </g>
              );
            }

            if (ord.action === "lock") {
              const bCenter = tileCenter(snapshot.beacons[ord.beaconId].pos);
              return (
                <g key={`plan-${ord.unitId}`} pointerEvents="none">
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={bCenter.x}
                    y2={bCenter.y}
                    stroke="#F59E0B"
                    strokeWidth="2"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={bCenter.x}
                    cy={bCenter.y}
                    r="35"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="2"
                  />
                </g>
              );
            }

            return null;
          })}

          {/* 4 Units (Blue Striker/Disruptor & Red Striker/Disruptor) */}
          {ALL_UNIT_IDS.map((uId) => {
            const unit = snapshot.units[uId];
            const center = tileCenter(unit.pos);
            const isBlue = unit.team === "blue";
            const color = isBlue ? "#38BDF8" : "#F43F5E";
            const fillDark = isBlue ? "#0E2942" : "#3B1320";
            const isSelected = isInteractive && selectedUnitId === uId;
            const canSelect = isInteractive && unit.team === planningTeam;

            return (
              <g
                key={uId}
                data-unit={uId}
                onClick={(e) => {
                  if (!canSelect) return;
                  e.stopPropagation();
                  onSelectUnit(uId);
                }}
                style={{
                  cursor: canSelect ? "pointer" : "default",
                  pointerEvents: canSelect ? "auto" : "none",
                }}
              >
                {isSelected && (
                  <circle
                    cx={center.x}
                    cy={center.y}
                    r="25"
                    fill="none"
                    stroke="#F1F5F9"
                    strokeWidth="1.75"
                    strokeDasharray="4 3"
                  />
                )}

                {unit.role === "striker" ? (
                  /* Striker: Crisp octagon/shield badge */
                  <polygon
                    points={`${center.x},${center.y - 20} ${center.x + 19},${center.y - 7} ${center.x + 15},${center.y + 16} ${center.x - 15},${center.y + 16} ${center.x - 19},${center.y - 7}`}
                    fill={fillDark}
                    stroke={color}
                    strokeWidth="2"
                  />
                ) : (
                  /* Disruptor: Crisp diamond emitter badge */
                  <polygon
                    points={`${center.x},${center.y - 21} ${center.x + 21},${center.y} ${center.x},${center.y + 21} ${center.x - 21},${center.y}`}
                    fill={fillDark}
                    stroke={color}
                    strokeWidth="2"
                  />
                )}

                <text
                  x={center.x}
                  y={center.y + 1}
                  textAnchor="middle"
                  fill="#F1F5F9"
                  fontSize="11"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                >
                  {unit.id}
                </text>
                <text
                  x={center.x}
                  y={center.y + 11}
                  textAnchor="middle"
                  fill={color}
                  fontSize="8"
                  fontWeight="500"
                >
                  {unit.role === "striker" ? "STR" : "DIS"}
                </text>

                {/* Stunned indicator tag */}
                {unit.stunnedLastTurn && (
                  <g>
                    <rect
                      x={center.x - 20}
                      y={center.y - 34}
                      width="40"
                      height="14"
                      rx="4"
                      fill="#14B8A6"
                    />
                    <text
                      x={center.x}
                      y={center.y - 24}
                      textAnchor="middle"
                      fill="#042F2E"
                      fontSize="8.5"
                      fontFamily="IBM Plex Mono, monospace"
                      fontWeight="600"
                    >
                      Stunned
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Turn Replay Scrubber & Timeline Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100/[0.08] bg-[#0D131D] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={maxScrubTurn === 0 || currentScrubValue <= 0}
            onClick={() =>
              onSelectReplayTurn(Math.max(0, currentScrubValue - 1))
            }
            aria-label="Previous turn"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-100/[0.08] bg-[#141D2B] text-[#CBD5E1] transition-colors duration-150 hover:text-[#F1F5F9] disabled:opacity-40"
          >
            <SkipBack size={14} strokeWidth={1.5} />
          </button>
          <button
            type="button"
            disabled={maxScrubTurn === 0}
            onClick={onToggleReplayPlay}
            aria-label={replayPlaying ? "Pause replay" : "Play replay"}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-100/[0.08] bg-[#141D2B] text-[#CBD5E1] transition-colors duration-150 hover:text-[#F1F5F9] disabled:opacity-40"
          >
            {replayPlaying ? (
              <Pause size={14} strokeWidth={1.5} />
            ) : (
              <Play size={14} strokeWidth={1.5} />
            )}
          </button>
          <button
            type="button"
            disabled={maxScrubTurn === 0 || currentScrubValue >= maxScrubTurn}
            onClick={() =>
              onSelectReplayTurn(Math.min(maxScrubTurn, currentScrubValue + 1))
            }
            aria-label="Next turn"
            className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-100/[0.08] bg-[#141D2B] text-[#CBD5E1] transition-colors duration-150 hover:text-[#F1F5F9] disabled:opacity-40"
          >
            <SkipForward size={14} strokeWidth={1.5} />
          </button>
          <span className="ml-1 font-mono text-[12px] text-[#94A3B8] tabular-nums">
            Replay scrubber
          </span>
        </div>

        <div className="flex flex-1 items-center gap-1 min-w-[180px]">
          {Array.from({ length: maxTurns }).map((_, idx) => {
            const turnNum = idx + 1;
            const recorded = turnNum <= history.length;
            const isSurgePip = turnNum >= 9;
            const isActivePip =
              viewingReplayTurn !== null
                ? viewingReplayTurn === turnNum
                : turnNum === activeTurn && history.length < maxTurns;
            const rec = history[idx];
            const blueWonTurn = rec && rec.scoreDelta.blue > rec.scoreDelta.red;
            const redWonTurn = rec && rec.scoreDelta.red > rec.scoreDelta.blue;

            let bg = "bg-[#1B2638]";
            if (recorded) {
              if (blueWonTurn) bg = "bg-[#38BDF8]/70";
              else if (redWonTurn) bg = "bg-[#F43F5E]/70";
              else bg = "bg-[#64748B]/70";
            }
            if (isActivePip) bg = "bg-[#F1F5F9]";

            return (
              <button
                key={turnNum}
                type="button"
                disabled={!recorded}
                title={`Turn ${turnNum}${isSurgePip ? " (Final Surge 2x Core)" : ""}`}
                onClick={() => onSelectReplayTurn(turnNum)}
                className={`group relative flex h-6 flex-1 flex-col items-center justify-center rounded transition-colors duration-150 disabled:cursor-default ${
                  recorded ? "hover:bg-slate-100/[0.08]" : ""
                }`}
              >
                <span className={`h-2 w-full rounded-sm ${bg}`} />
                {isSurgePip && (
                  <span className="mt-0.5 h-0.5 w-full rounded-full bg-[#F59E0B]/70" />
                )}
              </button>
            );
          })}
        </div>

        <span className="font-mono text-[12px] text-[#CBD5E1] tabular-nums">
          {viewingReplayTurn !== null
            ? `T${viewingReplayTurn}`
            : `T${Math.min(activeTurn, maxTurns)}`}
        </span>
      </div>
    </div>
  );
}
