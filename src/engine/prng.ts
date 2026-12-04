export const DAILY_SEED_PRESETS = [
  {
    id: "C9-BOOTH-DAY1",
    label: "Booth Day 1",
    description: "Balanced mid-lane barriers with open Core flank corridors",
  },
  {
    id: "C9-ARENA-FINALS",
    label: "Arena Finals",
    description: "Tight center bunker favoring EMP sightline traps",
  },
  {
    id: "C9-JETBRAINS-OPEN",
    label: "JetBrains Open",
    description: "Split flank pillars rewarding double-lock rotations",
  },
] as const;

export type SeedPresetId = (typeof DAILY_SEED_PRESETS)[number]["id"];

/**
 * Pure deterministic FNV-1a 32-bit hash.
 * Produces identical unsigned 32-bit hashes across every JS runtime.
 */
export function fnv1a32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function fnv1a32Hex(input: string): string {
  return fnv1a32(input).toString(16).padStart(8, "0");
}

export function hashSeedString(seedLabel: string): number {
  const normalized = seedLabel.trim().toUpperCase() || "C9-BOOTH-DAY1";
  const h = fnv1a32(`VAULTRUSH::${normalized}`);
  return h === 0 ? 0x9e3779b9 : h;
}

/**
 * Pure deterministic Mulberry32 PRNG returning floats in [0, 1).
 */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
