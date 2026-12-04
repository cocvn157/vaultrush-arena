import {
  Crosshair,
  Footprints,
  Lock,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  ALL_CARDINAL_DIRS,
  formatCoordLabel,
  getLockableBeacons,
  getTeamUnitIds,
  type ActionType,
  type BeaconId,
  type BeaconState,
  type CardinalDir,
  type GameMode,
  type TeamId,
  type TeamOrders,
  type UnitId,
  type UnitOrder,
  type UnitState,
} from "../engine";

interface CommandDeckProps {
  mode: GameMode;
  planningTeam: TeamId;
  units: Readonly<Record<UnitId, UnitState>>;
  beacons: Readonly<Record<BeaconId, BeaconState>>;
  selectedUnitId: UnitId;
  selectedAction: ActionType;
  plannedOrders: TeamOrders;
  disabled: boolean;
  onSelectUnit: (unitId: UnitId) => void;
  onSelectAction: (action: ActionType) => void;
  onSetEmpDirection: (dir: CardinalDir) => void;
  onSetLockBeacon: (beaconId: BeaconId) => void;
  onAutoPlan: () => void;
  onCommitTurn: () => void;
}

function summarizeOrder(order: UnitOrder): string {
  if (order.action === "dash") {
    return `Dash -> ${formatCoordLabel(order.target)}`;
  }
  if (order.action === "emp") {
    return `EMP Pulse ${order.direction}`;
  }
  const label =
    order.beaconId === "core"
      ? "Core"
      : order.beaconId === "north"
      ? "North"
      : "South";
  return `Beacon Lock ${label}`;
}

const DIR_LABELS: Readonly<Record<CardinalDir, string>> = {
  N: "North",
  E: "East",
  S: "South",
  W: "West",
};

export function CommandDeck({
  mode,
  planningTeam,
  units,
  beacons,
  selectedUnitId,
  selectedAction,
  plannedOrders,
  disabled,
  onSelectUnit,
  onSelectAction,
  onSetEmpDirection,
  onSetLockBeacon,
  onAutoPlan,
  onCommitTurn,
}: CommandDeckProps) {
  const teamIds = getTeamUnitIds(planningTeam);
  const strikerUnit = units[teamIds.striker];
  const disruptorUnit = units[teamIds.disruptor];
  const activeUnit = units[selectedUnitId];
  const lockable = getLockableBeacons(activeUnit, beacons);

  const activeOrder =
    selectedUnitId === teamIds.striker
      ? plannedOrders.striker
      : plannedOrders.disruptor;

  const teamAccent = planningTeam === "blue" ? "text-[#38BDF8]" : "text-[#F43F5E]";

  return (
    <section
      aria-label="Strike pair command console"
      className="flex flex-col gap-2.5 rounded-2xl border border-slate-100/[0.08] bg-[#141D2B] p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-[#F1F5F9]">
            {mode === "hotseat"
              ? planningTeam === "blue"
                ? "Blue Strike Pair orders"
                : "Red Strike Pair orders"
              : "Strike Pair command deck"}
          </h2>
          <p className="text-[12px] text-[#94A3B8]">
            Select unit, pick action, click grid tile or direction
          </p>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={onAutoPlan}
          className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-100/[0.10] bg-[#0D131D] px-2.5 text-[12px] font-medium text-[#CBD5E1] transition-colors duration-150 hover:border-slate-100/[0.18] hover:text-[#F1F5F9] disabled:opacity-40"
        >
          <Sparkles size={14} strokeWidth={1.5} className="text-[#94A3B8]" />
          <span>Auto-plan</span>
        </button>
      </div>

      {/* Unit Selector Pair */}
      <div className="grid grid-cols-2 gap-2">
        {[strikerUnit, disruptorUnit].map((unit) => {
          const isSelected = unit.id === selectedUnitId;
          const ord =
            unit.role === "striker"
              ? plannedOrders.striker
              : plannedOrders.disruptor;

          return (
            <button
              key={unit.id}
              type="button"
              disabled={disabled}
              onClick={() => onSelectUnit(unit.id)}
              className={`flex flex-col items-start gap-0.5 rounded-xl border p-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
                isSelected
                  ? "border-[#38BDF8]/60 bg-[#1B2638]"
                  : "border-slate-100/[0.08] bg-[#0D131D] hover:border-slate-100/[0.16]"
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className={`font-mono text-[12px] font-semibold ${teamAccent}`}>
                  {unit.id} · {unit.role === "striker" ? "Striker" : "Disruptor"}
                </span>
                <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
                  {formatCoordLabel(unit.pos)}
                </span>
              </div>
              <div className="text-[11px] text-[#94A3B8]">
                {unit.role === "striker"
                  ? "Lock power 2 · EMP range 3"
                  : "EMP range 4 · Lock power 1"}
              </div>
              <div className="mt-0.5 font-mono text-[11px] font-medium text-[#E2E8F0]">
                {summarizeOrder(ord)}
              </div>
            </button>
          );
        })}
      </div>

      {/* 3 Kinetic Action Selectors */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onSelectAction("dash")}
          className={`flex flex-col gap-1.5 rounded-xl border px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
            selectedAction === "dash"
              ? "border-[#38BDF8]/60 bg-[#1B2638] text-[#F1F5F9]"
              : "border-slate-100/[0.08] bg-[#0D131D] text-[#94A3B8] hover:border-slate-100/[0.16] hover:text-[#F1F5F9]"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <Footprints size={16} strokeWidth={1.5} />
            <kbd className="keycap">1</kbd>
          </div>
          <span className="text-[13px] font-medium">Dash</span>
          <span className="text-[11px] text-[#64748B]">Move 2 tiles</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onSelectAction("emp")}
          className={`flex flex-col gap-1.5 rounded-xl border px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] ${
            selectedAction === "emp"
              ? "border-[#14B8A6]/60 bg-[#1B2638] text-[#F1F5F9]"
              : "border-slate-100/[0.08] bg-[#0D131D] text-[#94A3B8] hover:border-slate-100/[0.16] hover:text-[#F1F5F9]"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <Zap size={16} strokeWidth={1.5} />
            <kbd className="keycap">2</kbd>
          </div>
          <span className="text-[13px] font-medium">EMP Pulse</span>
          <span className="text-[11px] text-[#64748B]">Stun & strip</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onSelectAction("lock")}
          className={`flex flex-col gap-1.5 rounded-xl border px-3 py-2.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
            selectedAction === "lock"
              ? "border-[#F59E0B]/60 bg-[#1B2638] text-[#F1F5F9]"
              : "border-slate-100/[0.08] bg-[#0D131D] text-[#94A3B8] hover:border-slate-100/[0.16] hover:text-[#F1F5F9]"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <Lock size={16} strokeWidth={1.5} />
            <kbd className="keycap">3</kbd>
          </div>
          <span className="text-[13px] font-medium">Beacon Lock</span>
          <span className="text-[11px] text-[#64748B]">Fortify relay</span>
        </button>
      </div>

      {/* Contextual Action Sub-Controls */}
      <div className="rounded-xl border border-slate-100/[0.08] bg-[#0D131D] px-3 py-2.5">
        {selectedAction === "dash" && (
          <div className="flex items-center justify-between gap-2 text-[12px] text-[#94A3B8]">
            <span className="flex items-center gap-2">
              <Crosshair size={15} strokeWidth={1.5} className="text-[#38BDF8]" />
              <span>
                Click any highlighted tile on the 7×5 grid to Dash {activeUnit.id}
              </span>
            </span>
            <span className="font-mono text-[#CBD5E1]">
              {activeOrder.action === "dash"
                ? formatCoordLabel(activeOrder.target)
                : formatCoordLabel(activeUnit.pos)}
            </span>
          </div>
        )}

        {selectedAction === "emp" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] text-[#94A3B8]">
              EMP line ({activeUnit.empRange} tiles, Priority 1)
            </span>
            <div className="flex items-center gap-1.5">
              {ALL_CARDINAL_DIRS.map((dir) => {
                const active =
                  activeOrder.action === "emp" && activeOrder.direction === dir;
                return (
                  <button
                    key={dir}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSetEmpDirection(dir)}
                    title={`Fire EMP ${DIR_LABELS[dir]}`}
                    className={`h-7 min-w-[34px] rounded-md border px-2 font-mono text-[12px] font-medium transition-colors duration-150 ${
                      active
                        ? "border-[#14B8A6] bg-[#14B8A6]/20 text-[#2DD4BF]"
                        : "border-slate-100/[0.10] bg-[#141D2B] text-[#CBD5E1] hover:border-slate-100/[0.20]"
                    }`}
                  >
                    {dir}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {selectedAction === "lock" && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] text-[#94A3B8]">
              {lockable.length > 0
                ? "Adjacent relay in lock range"
                : `Move ${activeUnit.id} within 1 tile of a relay to Lock`}
            </span>
            {lockable.length > 0 && (
              <div className="flex items-center gap-1.5">
                {lockable.map((bId) => {
                  const active =
                    activeOrder.action === "lock" &&
                    activeOrder.beaconId === bId;
                  return (
                    <button
                      key={bId}
                      type="button"
                      disabled={disabled}
                      onClick={() => onSetLockBeacon(bId)}
                      className={`h-7 rounded-md border px-2.5 text-[12px] font-medium transition-colors duration-150 ${
                        active
                          ? "border-[#F59E0B] bg-[#F59E0B]/20 text-[#FCD34D]"
                          : "border-slate-100/[0.10] bg-[#141D2B] text-[#CBD5E1] hover:border-slate-100/[0.20]"
                      }`}
                    >
                      Lock {beacons[bId].label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Primary Broadcast Commit Button (crisp off-white on dark obsidian) */}
      <button
        type="button"
        disabled={disabled}
        onClick={onCommitTurn}
        className="flex h-10 w-full items-center justify-between rounded-xl bg-[#F1F5F9] px-4 text-[13px] font-semibold text-[#0D131D] transition-colors duration-150 hover:bg-[#E2E8F0] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] disabled:opacity-45"
      >
        <span>
          {mode === "hotseat" && planningTeam === "blue"
            ? "Lock Blue orders -> Pass to Red"
            : "Commit simultaneous turn"}
        </span>
        <kbd className="keycap-dark">Space</kbd>
      </button>
    </section>
  );
}
