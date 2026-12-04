import { useCallback, useEffect, useState } from "react";
import {
  ALL_BEACON_IDS,
  BOOTH_CLOCK_SEC,
  commitHumanTurn,
  createMatch,
  createSuggestedTeamOrders,
  getLockableBeacons,
  getTeamUnitIds,
  getValidDashTargets,
  inferCardinalDirection,
  isFinalSurgeTurn,
  resolveTurn,
  sameCoord,
  type ActionType,
  type BeaconId,
  type CardinalDir,
  type Coord,
  type GameMode,
  type MatchState,
  type TeamId,
  type TeamOrders,
  type UnitId,
  type UnitOrder,
} from "./engine";
import { HeaderBar } from "./components/HeaderBar";
import { ScoreboardStrip } from "./components/ScoreboardStrip";
import { ArenaBoard } from "./components/ArenaBoard";
import { CommandDeck } from "./components/CommandDeck";
import { AiTelemetryPanel } from "./components/AiTelemetryPanel";
import { PostMatchCoachPanel } from "./components/PostMatchCoachPanel";
import { arenaAudio } from "./utils/sound";

function setOrderForTeamUnit(
  orders: TeamOrders,
  unitId: UnitId,
  nextOrder: UnitOrder
): TeamOrders {
  if (unitId === "B1" || unitId === "R1") {
    return { ...orders, striker: nextOrder };
  }
  return { ...orders, disruptor: nextOrder };
}

export default function App() {
  const [match, setMatch] = useState<MatchState>(() =>
    createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "booth-ai" })
  );
  const [planningTeam, setPlanningTeam] = useState<TeamId>("blue");
  const [stagedBlueHotseat, setStagedBlueHotseat] =
    useState<TeamOrders | null>(null);
  const [plannedOrders, setPlannedOrders] = useState<TeamOrders>(() =>
    createSuggestedTeamOrders(
      createMatch({ seedLabel: "C9-BOOTH-DAY1", mode: "booth-ai" }),
      "blue"
    )
  );
  const [selectedUnitId, setSelectedUnitId] = useState<UnitId>("B1");
  const [selectedAction, setSelectedAction] = useState<ActionType>("dash");
  const [viewingReplayTurn, setViewingReplayTurn] = useState<number | null>(
    null
  );
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [clockSec, setClockSec] = useState<number>(BOOTH_CLOCK_SEC);
  const [muted, setMuted] = useState<boolean>(false);

  const resetMatch = useCallback((nextSeed: string, nextMode: GameMode) => {
    const fresh = createMatch({ seedLabel: nextSeed, mode: nextMode });
    setMatch(fresh);
    setPlanningTeam("blue");
    setStagedBlueHotseat(null);
    setPlannedOrders(createSuggestedTeamOrders(fresh, "blue"));
    setSelectedUnitId("B1");
    setSelectedAction("dash");
    setViewingReplayTurn(null);
    setReplayPlaying(false);
    setClockSec(BOOTH_CLOCK_SEC);
    arenaAudio.playSelect();
  }, []);

  // 60-second Booth Countdown Timer (runs once Turn 1 is committed)
  useEffect(() => {
    if (
      match.status !== "playing" ||
      match.history.length === 0 ||
      viewingReplayTurn !== null ||
      clockSec <= 0
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setClockSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [match.status, match.history.length, viewingReplayTurn, clockSec]);

  // Replay Scrubber auto-play interval
  useEffect(() => {
    if (!replayPlaying) return;
    if (match.history.length === 0) {
      setReplayPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setViewingReplayTurn((prev) => {
        const current = prev ?? 0;
        if (current >= match.history.length) {
          setReplayPlaying(false);
          return match.history.length;
        }
        return current + 1;
      });
    }, 850);
    return () => window.clearInterval(timer);
  }, [replayPlaying, match.history.length]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      arenaAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleSelectUnit = useCallback(
    (unitId: UnitId) => {
      setSelectedUnitId(unitId);
      const currentOrd =
        unitId === "B1" || unitId === "R1"
          ? plannedOrders.striker
          : plannedOrders.disruptor;
      setSelectedAction(currentOrd.action);
      arenaAudio.playSelect();
    },
    [plannedOrders]
  );

  const handleSelectAction = useCallback(
    (action: ActionType) => {
      setSelectedAction(action);
      const unit = match.units[selectedUnitId];

      if (action === "emp") {
        const defaultDir: CardinalDir = unit.team === "blue" ? "E" : "W";
        setPlannedOrders((prev) =>
          setOrderForTeamUnit(prev, selectedUnitId, {
            unitId: selectedUnitId,
            action: "emp",
            direction: defaultDir,
          })
        );
      } else if (action === "lock") {
        const lockable = getLockableBeacons(unit, match.beacons);
        if (lockable.length > 0) {
          setPlannedOrders((prev) =>
            setOrderForTeamUnit(prev, selectedUnitId, {
              unitId: selectedUnitId,
              action: "lock",
              beaconId: lockable[0],
            })
          );
        }
      } else if (action === "dash") {
        setPlannedOrders((prev) => {
          const existing =
            selectedUnitId === "B1" || selectedUnitId === "R1"
              ? prev.striker
              : prev.disruptor;
          if (existing.action === "dash") return prev;
          return setOrderForTeamUnit(prev, selectedUnitId, {
            unitId: selectedUnitId,
            action: "dash",
            target: unit.pos,
          });
        });
      }
      arenaAudio.playSelect();
    },
    [match.beacons, match.units, selectedUnitId]
  );

  const handleSetEmpDirection = useCallback(
    (dir: CardinalDir) => {
      setSelectedAction("emp");
      setPlannedOrders((prev) =>
        setOrderForTeamUnit(prev, selectedUnitId, {
          unitId: selectedUnitId,
          action: "emp",
          direction: dir,
        })
      );
      arenaAudio.playSelect();
    },
    [selectedUnitId]
  );

  const handleSetLockBeacon = useCallback(
    (beaconId: BeaconId) => {
      setSelectedAction("lock");
      setPlannedOrders((prev) =>
        setOrderForTeamUnit(prev, selectedUnitId, {
          unitId: selectedUnitId,
          action: "lock",
          beaconId,
        })
      );
      arenaAudio.playSelect();
    },
    [selectedUnitId]
  );

  const handleTileClick = useCallback(
    (coord: Coord) => {
      if (match.status !== "playing" || viewingReplayTurn !== null) return;
      const unit = match.units[selectedUnitId];

      if (selectedAction === "dash") {
        const validTargets = getValidDashTargets(
          match.units,
          match.covers,
          selectedUnitId
        );
        if (validTargets.some((t) => sameCoord(t, coord))) {
          setPlannedOrders((prev) =>
            setOrderForTeamUnit(prev, selectedUnitId, {
              unitId: selectedUnitId,
              action: "dash",
              target: coord,
            })
          );
          arenaAudio.playSelect();
        }
        return;
      }

      if (selectedAction === "emp") {
        const dir = inferCardinalDirection(unit.pos, coord);
        if (dir) {
          handleSetEmpDirection(dir);
        }
        return;
      }

      if (selectedAction === "lock") {
        const lockable = getLockableBeacons(unit, match.beacons);
        const clickedBeacon = ALL_BEACON_IDS.find(
          (id) =>
            lockable.includes(id) && sameCoord(match.beacons[id].pos, coord)
        );
        if (clickedBeacon) {
          handleSetLockBeacon(clickedBeacon);
        }
      }
    },
    [
      match.status,
      match.units,
      match.covers,
      match.beacons,
      viewingReplayTurn,
      selectedUnitId,
      selectedAction,
      handleSetEmpDirection,
      handleSetLockBeacon,
    ]
  );

  const handleAutoPlan = useCallback(() => {
    if (match.status !== "playing" || viewingReplayTurn !== null) return;
    const suggested = createSuggestedTeamOrders(match, planningTeam);
    setPlannedOrders(suggested);
    const activeOrd =
      selectedUnitId === "B1" || selectedUnitId === "R1"
        ? suggested.striker
        : suggested.disruptor;
    setSelectedAction(activeOrd.action);
    arenaAudio.playSelect();
  }, [match, planningTeam, selectedUnitId, viewingReplayTurn]);

  const handleCommitTurn = useCallback(() => {
    if (match.status !== "playing" || viewingReplayTurn !== null) return;

    if (match.mode === "hotseat" && planningTeam === "blue") {
      setStagedBlueHotseat(plannedOrders);
      setPlanningTeam("red");
      const redSuggested = createSuggestedTeamOrders(match, "red");
      setPlannedOrders(redSuggested);
      setSelectedUnitId("R1");
      setSelectedAction(redSuggested.striker.action);
      arenaAudio.playCommit();
      return;
    }

    const nextMatch =
      match.mode === "hotseat" && stagedBlueHotseat !== null
        ? resolveTurn(match, { blue: stagedBlueHotseat, red: plannedOrders })
        : commitHumanTurn(match, plannedOrders);

    const lastRec = nextMatch.history[nextMatch.history.length - 1];
    if (nextMatch.status === "completed") {
      arenaAudio.playVictory();
    } else if (lastRec?.beams.some((b) => b.hitUnits.length > 0)) {
      arenaAudio.playEmp();
    } else if (lastRec?.events.some((e) => e.kind === "beacon-locked")) {
      arenaAudio.playBeaconLock();
    } else if (
      isFinalSurgeTurn(nextMatch.turn) &&
      !isFinalSurgeTurn(match.turn)
    ) {
      arenaAudio.playSurgeAlert();
    } else {
      arenaAudio.playCommit();
    }

    setMatch(nextMatch);
    setStagedBlueHotseat(null);
    setPlanningTeam("blue");

    if (nextMatch.status === "playing") {
      const nextSuggested = createSuggestedTeamOrders(nextMatch, "blue");
      setPlannedOrders(nextSuggested);
      const ids = getTeamUnitIds("blue");
      setSelectedUnitId(ids.striker);
      setSelectedAction(nextSuggested.striker.action);
    }
  }, [
    match,
    planningTeam,
    plannedOrders,
    stagedBlueHotseat,
    viewingReplayTurn,
  ]);

  // Global keyboard shortcuts (1/2/3 actions, Space commit, R reset)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "select" || tag === "textarea") return;

      if (e.key === "1") {
        handleSelectAction("dash");
      } else if (e.key === "2") {
        handleSelectAction("emp");
      } else if (e.key === "3") {
        handleSelectAction("lock");
      } else if (e.key === "r" || e.key === "R") {
        resetMatch(match.seedLabel, match.mode);
      } else if (e.code === "Space") {
        e.preventDefault();
        handleCommitTurn();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    handleSelectAction,
    handleCommitTurn,
    resetMatch,
    match.seedLabel,
    match.mode,
  ]);

  // Determine snapshot & record to render (Live vs Replay Scrubber)
  const displayedRecord =
    viewingReplayTurn !== null
      ? viewingReplayTurn > 0
        ? match.history[viewingReplayTurn - 1] ?? null
        : null
      : match.history[match.history.length - 1] ?? null;

  const displayedSnapshot =
    viewingReplayTurn !== null
      ? viewingReplayTurn === 0
        ? match.initialSnapshot
        : match.history[viewingReplayTurn - 1]?.snapshotAfter ??
          match.initialSnapshot
      : {
          units: match.units,
          beacons: match.beacons,
          covers: match.covers,
          scores: match.scores,
        };

  const displayedAiReadout =
    viewingReplayTurn !== null && viewingReplayTurn > 0
      ? match.history[viewingReplayTurn - 1]?.aiReadout ?? match.aiReadout
      : match.aiReadout;

  const isInteractive =
    match.status === "playing" && viewingReplayTurn === null;

  const handleToggleReplayPlay = () => {
    if (match.history.length === 0) return;
    setReplayPlaying((prev) => {
      if (!prev) {
        if (
          viewingReplayTurn === null ||
          viewingReplayTurn >= match.history.length
        ) {
          setViewingReplayTurn(0);
        }
      }
      return !prev;
    });
  };

  return (
    <div className="min-h-screen bg-[#0D131D] text-[#F1F5F9]">
      <HeaderBar
        mode={match.mode}
        seedLabel={match.seedLabel}
        muted={muted}
        onModeChange={(nextMode) => resetMatch(match.seedLabel, nextMode)}
        onSeedChange={(nextSeed) => resetMatch(nextSeed, match.mode)}
        onToggleMute={handleToggleMute}
        onReset={() => resetMatch(match.seedLabel, match.mode)}
      />

      <main className="mx-auto flex max-w-[1360px] flex-col gap-3 px-4 py-3 sm:px-6">
        <ScoreboardStrip
          scores={displayedSnapshot.scores}
          beacons={displayedSnapshot.beacons}
          turn={match.turn}
          maxTurns={match.maxTurns}
          status={match.status}
          mode={match.mode}
          clockSec={clockSec}
          viewingReplayTurn={viewingReplayTurn}
        />

        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1.42fr)_minmax(340px,0.98fr)]">
          {/* Left Hero Column: 7x5 SVG Tactical Arena + Replay Scrubber */}
          <ArenaBoard
            snapshot={displayedSnapshot}
            activeTurn={match.turn}
            maxTurns={match.maxTurns}
            history={match.history}
            viewingReplayTurn={viewingReplayTurn}
            replayPlaying={replayPlaying}
            isInteractive={isInteractive}
            planningTeam={planningTeam}
            selectedUnitId={selectedUnitId}
            selectedAction={selectedAction}
            plannedOrders={plannedOrders}
            lastBeams={displayedRecord?.beams ?? []}
            lastTurnNumber={displayedRecord?.turn ?? null}
            onSelectUnit={handleSelectUnit}
            onTileClick={handleTileClick}
            onSelectReplayTurn={(t) => {
              setReplayPlaying(false);
              setViewingReplayTurn(t);
            }}
            onToggleReplayPlay={handleToggleReplayPlay}
          />

          {/* Right Console Column */}
          <div className="flex flex-col gap-3">
            {match.status === "completed" ? (
              <PostMatchCoachPanel
                state={match}
                onJumpToTurn={(t) => {
                  setReplayPlaying(false);
                  setViewingReplayTurn(t);
                }}
                onRematch={() => resetMatch(match.seedLabel, match.mode)}
              />
            ) : (
              <CommandDeck
                mode={match.mode}
                planningTeam={planningTeam}
                units={match.units}
                beacons={match.beacons}
                selectedUnitId={selectedUnitId}
                selectedAction={selectedAction}
                plannedOrders={plannedOrders}
                disabled={!isInteractive}
                onSelectUnit={handleSelectUnit}
                onSelectAction={handleSelectAction}
                onSetEmpDirection={handleSetEmpDirection}
                onSetLockBeacon={handleSetLockBeacon}
                onAutoPlan={handleAutoPlan}
                onCommitTurn={handleCommitTurn}
              />
            )}

            <AiTelemetryPanel
              mode={match.mode}
              aiReadout={displayedAiReadout}
              latestRecord={displayedRecord}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
