import { Activity, Cpu } from "lucide-react";
import type { AiReadout, GameMode, TurnRecord } from "../engine";

interface AiTelemetryPanelProps {
  mode: GameMode;
  aiReadout: AiReadout;
  latestRecord: TurnRecord | null;
}

export function AiTelemetryPanel({
  mode,
  aiReadout,
  latestRecord,
}: AiTelemetryPanelProps) {
  const weightRows = [
    {
      label: "Core control",
      value: aiReadout.weights.coreControl,
      barColor: "bg-[#F59E0B]",
    },
    {
      label: "EMP disrupt",
      value: aiReadout.weights.empDisrupt,
      barColor: "bg-[#14B8A6]",
    },
    {
      label: "Flank counter",
      value: aiReadout.weights.flankCounter,
      barColor: "bg-[#F43F5E]",
    },
    {
      label: "Cover shield",
      value: aiReadout.weights.coverUse,
      barColor: "bg-[#94A3B8]",
    },
  ];

  const recentEvents = latestRecord
    ? latestRecord.events.slice(0, 4)
    : [];

  return (
    <section
      aria-label="Adaptive AI telemetry and event feed"
      className="flex flex-col gap-2.5 rounded-2xl border border-slate-100/[0.08] bg-[#141D2B] p-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cpu size={16} strokeWidth={1.5} className="text-[#94A3B8]" />
          <div>
            <h2 className="text-[14px] font-semibold text-[#F1F5F9]">
              {mode === "hotseat"
                ? "Tactical pattern telemetry"
                : "Adaptive AI counter-readout"}
            </h2>
            <p className="text-[12px] text-[#94A3B8]">
              Detected tendency: {aiReadout.archetypeLabel}
            </p>
          </div>
        </div>
        <span className="rounded-md border border-slate-100/[0.08] bg-[#0D131D] px-2 py-1 font-mono text-[11px] font-medium text-[#CBD5E1] tabular-nums">
          {aiReadout.confidencePct}% read
        </span>
      </div>

      {/* Live Adaptation Headline */}
      <div className="rounded-xl border border-slate-100/[0.08] bg-[#0D131D] px-3 py-2">
        <p className="text-[12.5px] font-medium leading-snug text-[#F1F5F9]">
          {aiReadout.headline}
        </p>
        <p className="mt-0.5 text-[11.5px] leading-snug text-[#94A3B8]">
          {aiReadout.detail}
        </p>
      </div>

      {/* Strategy Weight Bars */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
        {weightRows.map((row) => (
          <div key={row.label} className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[#94A3B8]">{row.label}</span>
              <span className="font-mono text-[#E2E8F0] tabular-nums">
                {row.value}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0D131D]">
              <div
                className={`h-full rounded-full ${row.barColor} transition-[width] duration-200`}
                style={{ width: `${Math.min(100, row.value * 1.55)}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Last Turn Event Feed */}
      <div className="border-t border-slate-100/[0.08] pt-2">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#CBD5E1]">
            <Activity size={14} strokeWidth={1.5} className="text-[#94A3B8]" />
            <span>
              {latestRecord
                ? `Turn ${latestRecord.turn} resolution log`
                : "Turn resolution log"}
            </span>
          </span>
          {latestRecord && (
            <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
              +{latestRecord.scoreDelta.blue} Blue / +{latestRecord.scoreDelta.red} Red
            </span>
          )}
        </div>

        {recentEvents.length === 0 ? (
          <p className="text-[12px] text-[#64748B]">
            Commit Turn 1 orders to inspect simultaneous EMP, Dash, and Beacon Lock execution.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {recentEvents.map((ev, idx) => (
              <li
                key={`${latestRecord?.turn}-${idx}`}
                className="flex items-baseline justify-between gap-2 text-[12px]"
              >
                <span className="flex items-baseline gap-2 min-w-0">
                  <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                    P{ev.phase}
                  </span>
                  <span className="truncate text-[#CBD5E1]">{ev.summary}</span>
                </span>
                {typeof ev.points === "number" && ev.points > 0 && (
                  <span
                    className={`font-mono text-[11px] font-medium shrink-0 tabular-nums ${
                      ev.team === "blue" ? "text-[#38BDF8]" : "text-[#F43F5E]"
                    }`}
                  >
                    +{ev.points}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
