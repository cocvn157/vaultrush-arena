import { useState } from "react";
import { Check, Copy, Download, RotateCcw, Trophy } from "lucide-react";
import {
  buildJsonDossier,
  buildMarkdownSummary,
  buildMatchSummary,
  type MatchState,
} from "../engine";

interface PostMatchCoachPanelProps {
  state: MatchState;
  onJumpToTurn: (turn: number) => void;
  onRematch: () => void;
}

export function PostMatchCoachPanel({
  state,
  onJumpToTurn,
  onRematch,
}: PostMatchCoachPanelProps) {
  const [copied, setCopied] = useState(false);
  const summary = buildMatchSummary(state);

  const winnerHeading =
    summary.winner === "blue"
      ? "Cloud9 Blue victory"
      : summary.winner === "red"
      ? "Adaptive AI Red victory"
      : "Deadlocked draw";

  const handleCopyMarkdown = async () => {
    const md = buildMarkdownSummary(state);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadJson = () => {
    const dossier = buildJsonDossier(state);
    const blob = new Blob([JSON.stringify(dossier, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vaultrush-dossier-${state.seedLabel.toLowerCase()}-${state.replayDigestHex}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label="Post-match esports micro-coach"
      className="flex flex-col gap-2.5 rounded-2xl border border-slate-100/[0.12] bg-[#141D2B] p-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#F59E0B]/35 bg-[#F59E0B]/10 text-[#FCD34D]">
            <Trophy size={16} strokeWidth={1.5} />
          </div>
          <div>
            <h2 className="text-[16px] font-semibold text-[#F1F5F9]">
              {winnerHeading}
            </h2>
            <p className="font-mono text-[12px] text-[#94A3B8] tabular-nums">
              Final {summary.finalScores.blue} – {summary.finalScores.red} · Digest{" "}
              {state.replayDigestHex}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-[11px] text-[#94A3B8]">Coach grade</span>
          <span className="font-mono text-[22px] font-semibold leading-none text-[#38BDF8]">
            {summary.grade}
          </span>
        </div>
      </div>

      {/* Pivotal Turn Quick Jump */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100/[0.08] bg-[#0D131D] px-3 py-2">
        <span className="text-[12px] text-[#CBD5E1]">
          {summary.pivotalSwingSummary}
        </span>
        <button
          type="button"
          onClick={() => onJumpToTurn(summary.pivotalTurn)}
          className="rounded-md border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-2 py-1 font-mono text-[11px] font-medium text-[#38BDF8] transition-colors duration-150 hover:bg-[#38BDF8]/20"
        >
          Inspect Turn {summary.pivotalTurn}
        </button>
      </div>

      {/* 3-Bullet Esports Coaching Breakdown */}
      <div className="flex flex-col gap-2">
        <h3 className="text-[13px] font-semibold text-[#F1F5F9]">
          Post-match esports micro-coach
        </h3>
        {summary.bullets.map((bullet) => (
          <div
            key={bullet.id}
            className="rounded-xl border border-slate-100/[0.08] bg-[#0D131D] px-3 py-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#F1F5F9]">
                {bullet.category}: {bullet.title}
              </span>
              <span className="font-mono text-[11px] text-[#94A3B8] tabular-nums">
                {bullet.metric}
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] leading-snug text-[#94A3B8]">
              {bullet.takeaway}
            </p>
          </div>
        ))}
      </div>

      {/* Export Share Card & Rematch Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={handleCopyMarkdown}
          className="flex h-9 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-100/[0.12] bg-[#0D131D] px-3 text-[12px] font-medium text-[#E2E8F0] transition-colors duration-150 hover:border-slate-100/[0.22]"
        >
          {copied ? (
            <Check size={15} strokeWidth={1.5} className="text-[#14B8A6]" />
          ) : (
            <Copy size={15} strokeWidth={1.5} className="text-[#94A3B8]" />
          )}
          <span>{copied ? "Copied summary" : "Copy Markdown"}</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadJson}
          className="flex h-9 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-100/[0.12] bg-[#0D131D] px-3 text-[12px] font-medium text-[#E2E8F0] transition-colors duration-150 hover:border-slate-100/[0.22]"
        >
          <Download size={15} strokeWidth={1.5} className="text-[#94A3B8]" />
          <span>Export JSON</span>
        </button>

        <button
          type="button"
          onClick={onRematch}
          className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#F1F5F9] px-4 text-[13px] font-semibold text-[#0D131D] transition-colors duration-150 hover:bg-[#E2E8F0] active:scale-[0.99]"
        >
          <RotateCcw size={15} strokeWidth={1.5} />
          <span>Play rematch</span>
          <kbd className="keycap-dark">R</kbd>
        </button>
      </div>
    </section>
  );
}
