import { RotateCcw, Volume2, VolumeX } from "lucide-react";
import { DAILY_SEED_PRESETS, type GameMode } from "../engine";

interface HeaderBarProps {
  mode: GameMode;
  seedLabel: string;
  muted: boolean;
  onModeChange: (mode: GameMode) => void;
  onSeedChange: (seedLabel: string) => void;
  onToggleMute: () => void;
  onReset: () => void;
}

const MODE_OPTIONS: ReadonlyArray<{ id: GameMode; label: string }> = [
  { id: "booth-ai", label: "Booth AI" },
  { id: "daily-seed", label: "Daily seed" },
  { id: "hotseat", label: "2P hotseat" },
];

export function HeaderBar({
  mode,
  seedLabel,
  muted,
  onModeChange,
  onSeedChange,
  onToggleMute,
  onReset,
}: HeaderBarProps) {
  return (
    <header className="w-full border-b border-slate-100/[0.08] bg-[#141D2B]">
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-100/[0.12] bg-[#0D131D]">
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="2"
                y="2"
                width="14"
                height="14"
                rx="3"
                stroke="#38BDF8"
                strokeWidth="1.5"
              />
              <path
                d="M5.5 12.5L9 5.5L12.5 12.5"
                stroke="#F1F5F9"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="9" cy="11.5" r="1.5" fill="#F59E0B" />
            </svg>
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] font-semibold leading-tight text-[#F1F5F9]">
              VaultRush Arena
            </h1>
            <p className="text-[12px] leading-tight text-[#94A3B8]">
              60-second booth tactical showdown
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Match mode"
            className="flex items-center rounded-lg border border-slate-100/[0.08] bg-[#0D131D] p-1"
          >
            {MODE_OPTIONS.map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onModeChange(opt.id)}
                  className={`h-7 rounded-md px-2.5 text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
                    active
                      ? "bg-[#1C2738] text-[#F1F5F9]"
                      : "text-[#94A3B8] hover:text-[#F1F5F9]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <label className="flex items-center gap-2 rounded-lg border border-slate-100/[0.08] bg-[#0D131D] px-2.5 h-9">
            <span className="text-[12px] text-[#64748B]">Seed</span>
            <select
              aria-label="Arena seed"
              value={seedLabel}
              onChange={(e) => onSeedChange(e.target.value)}
              className="bg-transparent font-mono text-[12px] font-medium text-[#F1F5F9] focus:outline-none"
            >
              {DAILY_SEED_PRESETS.map((preset) => (
                <option
                  key={preset.id}
                  value={preset.id}
                  className="bg-[#141D2B] text-[#F1F5F9]"
                >
                  {preset.id}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
            title={muted ? "Unmute sound" : "Mute sound"}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-100/[0.08] bg-[#0D131D] text-[#94A3B8] transition-colors duration-150 hover:border-slate-100/[0.16] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            {muted ? (
              <VolumeX size={16} strokeWidth={1.5} />
            ) : (
              <Volume2 size={16} strokeWidth={1.5} />
            )}
          </button>

          <button
            type="button"
            onClick={onReset}
            className="flex h-9 items-center gap-2 rounded-lg border border-slate-100/[0.08] bg-[#0D131D] px-3 text-[12px] font-medium text-[#CBD5E1] transition-colors duration-150 hover:border-slate-100/[0.16] hover:text-[#F1F5F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <RotateCcw size={16} strokeWidth={1.5} className="text-[#94A3B8]" />
            <span>Reset</span>
            <kbd className="keycap hidden sm:inline-flex">R</kbd>
          </button>
        </div>
      </div>
    </header>
  );
}
