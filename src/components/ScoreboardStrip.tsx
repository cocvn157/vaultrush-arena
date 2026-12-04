import { Clock, Radio, Shield } from "lucide-react";
import {
  ALL_BEACON_IDS,
  isFinalSurgeTurn,
  type BeaconId,
  type BeaconState,
  type GameMode,
  type TeamId,
} from "../engine";

interface ScoreboardStripProps {
  scores: Readonly<Record<TeamId, number>>;
  beacons: Readonly<Record<BeaconId, BeaconState>>;
  turn: number;
  maxTurns: number;
  status: "playing" | "completed";
  mode: GameMode;
  clockSec: number;
  viewingReplayTurn: number | null;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ScoreboardStrip({
  scores,
  beacons,
  turn,
  maxTurns,
  status,
  mode,
  clockSec,
  viewingReplayTurn,
}: ScoreboardStripProps) {
  const displayTurn = viewingReplayTurn ?? turn;
  const surgeActive = displayTurn >= 9 && isFinalSurgeTurn(displayTurn);
  const blueBeacons = ALL_BEACON_IDS.filter(
    (id) => beacons[id].owner === "blue"
  ).length;
  const redBeacons = ALL_BEACON_IDS.filter(
    (id) => beacons[id].owner === "red"
  ).length;

  return (
    <section
      aria-label="Match scoreboard"
      className="rounded-xl border border-slate-100/[0.08] bg-[#141D2B] px-4 py-2"
    >
      <div className="grid grid-cols-1 items-center gap-3 md:grid-cols-[1fr_auto_1fr]">
        {/* Cloud9 Blue */}
        <div className="flex items-center justify-between gap-3 md:justify-start">
          <div className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#38BDF8]" />
            <div>
              <div className="text-[13px] font-medium text-[#F1F5F9]">
                {mode === "hotseat" ? "Blue Strike Pair" : "Cloud9 Blue"}
              </div>
              <div className="flex items-center gap-1.5 text-[12px] text-[#94A3B8] tabular-nums">
                <Radio size={14} strokeWidth={1.5} className="text-[#64748B]" />
                <span>{blueBeacons} of 3 relays</span>
              </div>
            </div>
          </div>
          <div className="font-mono text-[28px] font-semibold leading-none text-[#38BDF8] tabular-nums md:ml-auto md:pr-2">
            {scores.blue}
          </div>
        </div>

        {/* Center Match Telemetry */}
        <div className="flex flex-wrap items-center justify-center gap-2 border-y border-slate-100/[0.08] py-2 md:border-x md:border-y-0 md:px-5 md:py-0">
          <div className="flex items-center gap-2 rounded-lg border border-slate-100/[0.08] bg-[#0D131D] px-3 py-1.5">
            <span className="text-[12px] text-[#94A3B8]">
              {viewingReplayTurn !== null ? "Replay" : "Turn"}
            </span>
            <span className="font-mono text-[13px] font-semibold text-[#F1F5F9] tabular-nums">
              {viewingReplayTurn !== null
                ? `${viewingReplayTurn} / ${maxTurns}`
                : status === "completed"
                ? `${maxTurns} / ${maxTurns}`
                : `${turn} / ${maxTurns}`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-100/[0.08] bg-[#0D131D] px-3 py-1.5">
            <Clock size={14} strokeWidth={1.5} className="text-[#94A3B8]" />
            <span className="font-mono text-[13px] font-medium text-[#F1F5F9] tabular-nums">
              {formatClock(clockSec)}
            </span>
          </div>

          <div
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium ${
              surgeActive
                ? "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FCD34D]"
                : "border-slate-100/[0.08] bg-[#0D131D] text-[#94A3B8]"
            }`}
          >
            <Shield size={14} strokeWidth={1.5} />
            <span>
              {surgeActive ? "Final Surge: Core 2x" : "Turns 9–12: Core 2x"}
            </span>
          </div>
        </div>

        {/* Rival Red */}
        <div className="flex items-center justify-between gap-3 md:justify-end">
          <div className="font-mono text-[28px] font-semibold leading-none text-[#F43F5E] tabular-nums md:order-1 md:mr-auto md:pl-2">
            {scores.red}
          </div>
          <div className="flex items-center gap-2.5 md:order-2">
            <div className="text-right">
              <div className="text-[13px] font-medium text-[#F1F5F9]">
                {mode === "hotseat" ? "Red Strike Pair" : "Adaptive AI"}
              </div>
              <div className="flex items-center justify-end gap-1.5 text-[12px] text-[#94A3B8] tabular-nums">
                <span>{redBeacons} of 3 relays</span>
                <Radio size={14} strokeWidth={1.5} className="text-[#64748B]" />
              </div>
            </div>
            <span className="h-2.5 w-2.5 rounded-full bg-[#F43F5E]" />
          </div>
        </div>
      </div>
    </section>
  );
}
