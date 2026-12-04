import { createMatch } from "./boardFactory";
import { resolveTurn } from "./turnResolver";
import {
  type CoachBullet,
  type MatchConfig,
  type MatchState,
  type MatchSummary,
  type ReplayDossier,
  type TeamId,
  type TurnOrders,
} from "./types";

/**
 * Deterministically replays a match from initial seed + config + exact turn orders list.
 */
export function replayMatchFromOrders(
  config: MatchConfig,
  turnOrdersList: readonly TurnOrders[]
): MatchState {
  let state = createMatch(config);
  for (const orders of turnOrdersList) {
    state = resolveTurn(state, orders);
  }
  return state;
}

/**
 * Generates a grounded 3-bullet Esports Micro-Coach breakdown from actual match telemetry.
 */
export function buildMatchSummary(state: MatchState): MatchSummary {
  const { scores, playerTelemetry: t, history } = state;
  const winner: TeamId | "draw" =
    scores.blue > scores.red
      ? "blue"
      : scores.red > scores.blue
      ? "red"
      : "draw";
  const scoreMargin = scores.blue - scores.red;

  const empHitRatePct =
    t.empFireCount > 0
      ? Math.min(100, Math.round((t.empStunCount / t.empFireCount) * 100))
      : 0;
  const totalBeaconHoldTurns = t.coreHoldTurns + t.flankHoldTurns;
  const totalBluePoints = Math.max(1, scores.blue);
  const surgeSharePct = Math.round((t.surgeBluePoints / totalBluePoints) * 100);

  // Identify pivotal turn with largest absolute net score swing
  let pivotalTurn = history.length > 0 ? history[0].turn : 1;
  let maxAbsSwing = -1;
  let pivotalSwingSummary = "Opening positioning turn";

  for (const rec of history) {
    const net = rec.scoreDelta.blue - rec.scoreDelta.red;
    if (Math.abs(net) > maxAbsSwing) {
      maxAbsSwing = Math.abs(net);
      pivotalTurn = rec.turn;
      const leader = net >= 0 ? "Blue" : "Red";
      const sign = net >= 0 ? "+" : "";
      pivotalSwingSummary = `Turn ${rec.turn}${
        rec.isFinalSurge ? " (Final Surge)" : ""
      }: ${leader} swing ${sign}${net} pts (${rec.scoreDelta.blue} vs ${
        rec.scoreDelta.red
      })`;
    }
  }

  let grade: "S" | "A" | "B" | "C" = "C";
  if (winner === "blue" && scoreMargin >= 80) grade = "S";
  else if (winner === "blue" && scoreMargin >= 20) grade = "A";
  else if (winner === "blue" || winner === "draw" || scoreMargin >= -40)
    grade = "B";

  const bullets: CoachBullet[] = [
    {
      id: "tempo-surge",
      category: "Tempo & Surge",
      title:
        t.surgeBluePoints >= t.surgeRedPoints
          ? "Final Surge Core timing decided the scoreboard"
          : "Surrendered Final Surge 2x Core window",
      metric: `Surge ${t.surgeBluePoints} vs ${t.surgeRedPoints} pts (${t.coreHoldTurns} Core holds)`,
      takeaway:
        t.surgeBluePoints >= t.surgeRedPoints
          ? `Blue banked ${surgeSharePct}% of total points during Turns 9–12. Keep Striker within 1 tile of Core entering Turn 8 to fortify before the 2x multiplier.`
          : `Red outscored Blue by ${
              t.surgeRedPoints - t.surgeBluePoints
            } pts in Turns 9–12. Stage Blue Striker on Core by Turn 8 so its 2-power Lock beats enemy fortification.`,
    },
    {
      id: "emp-sightlines",
      category: "EMP & Sightlines",
      title:
        empHitRatePct >= 50 && t.empFireCount > 0
          ? "High-efficiency EMP interrupts broke enemy tempo"
          : "EMP conversion and stun exposure need tighter spacing",
      metric: `${t.empStunCount}/${t.empFireCount} EMP stuns (${empHitRatePct}%) · ${t.stunTakenCount} stuns taken`,
      takeaway:
        t.stunTakenCount > t.empStunCount
          ? `Blue absorbed ${t.stunTakenCount} EMP stuns, losing Dash/Lock priority. Use mid-lane cover blocks to break Red Disruptor's 4-tile orthogonal sightline.`
          : t.empFireCount === 0
          ? `Zero EMP Pulses fired. Remember EMP resolves at Priority 1 before Dash and Beacon Lock—fire it to cancel Red captures on contested relays.`
          : `Converting ${empHitRatePct}% of EMP casts disrupted Red's priority phase cleanly. Pair Disruptor EMP with Striker Beacon Lock on the same turn.`,
    },
    {
      id: "counter-adaptation",
      category: "Counter-Adaptation",
      title: `AI profiled you as ${state.aiReadout.archetypeLabel}`,
      metric: `Core pushes: ${t.corePushCount} · Flank holds: ${t.flankHoldTurns} · Splits: ${t.doubleLockTurns}`,
      takeaway:
        state.aiReadout.archetype === "core-rush"
          ? `Red raised Core defense weight to ${state.aiReadout.weights.coreControl}%. Fake a Turn 3 center approach, then pivot Disruptor to an unguarded outer beacon.`
          : state.aiReadout.archetype === "flank-emp"
          ? `Red raised cover-avoidance weight to ${state.aiReadout.weights.coverUse}%. Use your Striker to crack mid-cover or force Red off Core while Disruptor holds the cross-lane.`
          : state.aiReadout.archetype === "double-lock"
          ? `Red raised flank counter weight to ${state.aiReadout.weights.flankCounter}%. Collapse both units back to Core before Turn 9 to punish over-extended wing dashes.`
          : `Your balanced opening kept Red's confidence at ${state.aiReadout.confidencePct}%. Pivot decisively into a 2-beacon lock on Turns 7–9 to build an insurmountable margin.`,
    },
  ];

  return {
    winner,
    finalScores: { ...scores },
    scoreMargin,
    grade,
    pivotalTurn,
    pivotalSwingSummary,
    empHitRatePct,
    totalBeaconHoldTurns,
    surgeSharePct,
    bullets,
  };
}

export function buildJsonDossier(state: MatchState): ReplayDossier {
  const coaching = buildMatchSummary(state);
  return {
    schemaVersion: "vaultrush.dossier.v1",
    project: "VaultRush Arena",
    seedLabel: state.seedLabel,
    seedInt: state.seedInt,
    mode: state.mode,
    turnsPlayed: state.history.length,
    replayDigestHex: state.replayDigestHex,
    finalScores: { ...state.scores },
    winner: state.winner,
    finalAiProfile: state.aiReadout,
    coaching,
    turnLog: state.history.map((rec) => ({
      turn: rec.turn,
      isFinalSurge: rec.isFinalSurge,
      blueOrders: rec.orders.blue,
      redOrders: rec.orders.red,
      scoreAfter: rec.scoreAfter,
      aiArchetype: rec.aiReadout.archetype,
      turnDigestHex: rec.turnDigestHex,
    })),
  };
}

export function buildMarkdownSummary(state: MatchState): string {
  const summary = buildMatchSummary(state);
  const outcomeLabel =
    summary.winner === "blue"
      ? "Cloud9 Blue Victory"
      : summary.winner === "red"
      ? "Adaptive AI Red Victory"
      : "Draw";

  const lines = [
    `# VaultRush Arena — Post-Match Tactical Dossier`,
    ``,
    `- **Result:** ${outcomeLabel} (${summary.finalScores.blue} – ${summary.finalScores.red}, Grade ${summary.grade})`,
    `- **Mode / Seed:** \`${state.mode}\` / \`${state.seedLabel}\``,
    `- **Turns Played:** ${state.history.length} / ${state.maxTurns}`,
    `- **AI Profile Detected:** ${state.aiReadout.archetypeLabel} (${state.aiReadout.confidencePct}% confidence)`,
    `- **Pivotal Turn:** ${summary.pivotalSwingSummary}`,
    `- **Deterministic Replay Digest (FNV-1a):** \`${state.replayDigestHex}\``,
    ``,
    `## Esports Micro-Coach Breakdown`,
    ...summary.bullets.map(
      (b, idx) =>
        `${idx + 1}. **${b.category} — ${b.title}** (${b.metric}): ${b.takeaway}`
    ),
  ];

  return lines.join("\n");
}
