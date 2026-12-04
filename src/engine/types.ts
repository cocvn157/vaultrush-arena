export const ARENA_COLS = 7;
export const ARENA_ROWS = 5;
export const MAX_TURNS = 12;
export const FINAL_SURGE_START_TURN = 9;
export const BOOTH_CLOCK_SEC = 60;

export const BEACON_BASE_POINTS = 20;
export const CORE_SURGE_MULTIPLIER = 2;
export const CAPTURE_BONUS_POINTS = 10;
export const EMP_STUN_BONUS_POINTS = 5;

export const STRIKER_DASH_RANGE = 2;
export const DISRUPTOR_DASH_RANGE = 2;
export const STRIKER_EMP_RANGE = 3;
export const DISRUPTOR_EMP_RANGE = 4;
export const STRIKER_LOCK_POWER = 2;
export const DISRUPTOR_LOCK_POWER = 1;

export type TeamId = "blue" | "red";
export type UnitRole = "striker" | "disruptor";
export type UnitId = "B1" | "B2" | "R1" | "R2";
export type BeaconId = "north" | "core" | "south";
export type CardinalDir = "N" | "E" | "S" | "W";
export type ActionType = "dash" | "emp" | "lock";
export type GameMode = "booth-ai" | "daily-seed" | "hotseat";
export type AiProfileArchetype =
  | "balanced"
  | "core-rush"
  | "flank-emp"
  | "double-lock";

export interface Coord {
  readonly col: number;
  readonly row: number;
}

export interface UnitState {
  readonly id: UnitId;
  readonly team: TeamId;
  readonly role: UnitRole;
  readonly callsign: string;
  readonly pos: Coord;
  readonly stunnedLastTurn: boolean;
  readonly empRange: number;
  readonly dashRange: number;
  readonly lockPower: number;
}

export interface BeaconState {
  readonly id: BeaconId;
  readonly label: string;
  readonly pos: Coord;
  readonly owner: TeamId | null;
  readonly fortified: boolean;
}

export interface CoverBlock {
  readonly id: string;
  readonly pos: Coord;
  readonly hp: number;
  readonly maxHp: number;
}

export type UnitOrder =
  | {
      readonly unitId: UnitId;
      readonly action: "dash";
      readonly target: Coord;
    }
  | {
      readonly unitId: UnitId;
      readonly action: "emp";
      readonly direction: CardinalDir;
    }
  | {
      readonly unitId: UnitId;
      readonly action: "lock";
      readonly beaconId: BeaconId;
    };

export interface TeamOrders {
  readonly striker: UnitOrder;
  readonly disruptor: UnitOrder;
}

export interface TurnOrders {
  readonly blue: TeamOrders;
  readonly red: TeamOrders;
}

export interface EmpBeamVisual {
  readonly unitId: UnitId;
  readonly team: TeamId;
  readonly origin: Coord;
  readonly direction: CardinalDir;
  readonly tiles: readonly Coord[];
  readonly hitUnits: readonly UnitId[];
  readonly hitCoverId: string | null;
  readonly strippedBeaconId: BeaconId | null;
}

export type TurnEventKind =
  | "emp-fire"
  | "emp-stun"
  | "cover-damaged"
  | "cover-destroyed"
  | "beacon-stripped"
  | "dash-move"
  | "dash-blocked"
  | "collision-bounce"
  | "action-canceled"
  | "beacon-locked"
  | "beacon-contested"
  | "beacon-score";

export interface TurnEvent {
  readonly phase: 1 | 2 | 3 | 4;
  readonly kind: TurnEventKind;
  readonly team: TeamId | null;
  readonly unitId?: UnitId;
  readonly targetUnitId?: UnitId;
  readonly beaconId?: BeaconId;
  readonly points?: number;
  readonly summary: string;
}

export interface AiStrategyWeights {
  readonly coreControl: number;
  readonly empDisrupt: number;
  readonly flankCounter: number;
  readonly beaconLock: number;
  readonly coverUse: number;
}

export interface PlayerTelemetry {
  readonly turnsObserved: number;
  readonly corePushCount: number;
  readonly flankMoveCount: number;
  readonly empFireCount: number;
  readonly empStunCount: number;
  readonly lockActionCount: number;
  readonly doubleLockTurns: number;
  readonly stunTakenCount: number;
  readonly coreHoldTurns: number;
  readonly flankHoldTurns: number;
  readonly surgeBluePoints: number;
  readonly surgeRedPoints: number;
}

export interface AiReadout {
  readonly archetype: AiProfileArchetype;
  readonly archetypeLabel: string;
  readonly headline: string;
  readonly detail: string;
  readonly weights: AiStrategyWeights;
  readonly confidencePct: number;
}

export interface BoardSnapshot {
  readonly units: Readonly<Record<UnitId, UnitState>>;
  readonly beacons: Readonly<Record<BeaconId, BeaconState>>;
  readonly covers: readonly CoverBlock[];
  readonly scores: Readonly<Record<TeamId, number>>;
}

export interface TurnRecord {
  readonly turn: number;
  readonly isFinalSurge: boolean;
  readonly orders: TurnOrders;
  readonly beams: readonly EmpBeamVisual[];
  readonly events: readonly TurnEvent[];
  readonly scoreBefore: Readonly<Record<TeamId, number>>;
  readonly scoreAfter: Readonly<Record<TeamId, number>>;
  readonly scoreDelta: Readonly<Record<TeamId, number>>;
  readonly snapshotAfter: BoardSnapshot;
  readonly aiReadout: AiReadout;
  readonly turnDigestHex: string;
}

export interface MatchConfig {
  readonly seedLabel: string;
  readonly mode: GameMode;
}

export interface MatchState {
  readonly seedLabel: string;
  readonly seedInt: number;
  readonly mode: GameMode;
  readonly turn: number;
  readonly maxTurns: number;
  readonly status: "playing" | "completed";
  readonly winner: TeamId | "draw" | null;
  readonly units: Readonly<Record<UnitId, UnitState>>;
  readonly beacons: Readonly<Record<BeaconId, BeaconState>>;
  readonly covers: readonly CoverBlock[];
  readonly scores: Readonly<Record<TeamId, number>>;
  readonly initialSnapshot: BoardSnapshot;
  readonly history: readonly TurnRecord[];
  readonly playerTelemetry: PlayerTelemetry;
  readonly aiReadout: AiReadout;
  readonly replayDigestHex: string;
}

export interface CoachBullet {
  readonly id: string;
  readonly category: "Tempo & Surge" | "EMP & Sightlines" | "Counter-Adaptation";
  readonly title: string;
  readonly metric: string;
  readonly takeaway: string;
}

export interface MatchSummary {
  readonly winner: TeamId | "draw";
  readonly finalScores: Readonly<Record<TeamId, number>>;
  readonly scoreMargin: number;
  readonly grade: "S" | "A" | "B" | "C";
  readonly pivotalTurn: number;
  readonly pivotalSwingSummary: string;
  readonly empHitRatePct: number;
  readonly totalBeaconHoldTurns: number;
  readonly surgeSharePct: number;
  readonly bullets: readonly CoachBullet[];
}

export interface ReplayDossier {
  readonly schemaVersion: "vaultrush.dossier.v1";
  readonly project: "VaultRush Arena";
  readonly seedLabel: string;
  readonly seedInt: number;
  readonly mode: GameMode;
  readonly turnsPlayed: number;
  readonly replayDigestHex: string;
  readonly finalScores: Readonly<Record<TeamId, number>>;
  readonly winner: TeamId | "draw" | null;
  readonly finalAiProfile: AiReadout;
  readonly coaching: MatchSummary;
  readonly turnLog: readonly {
    readonly turn: number;
    readonly isFinalSurge: boolean;
    readonly blueOrders: TeamOrders;
    readonly redOrders: TeamOrders;
    readonly scoreAfter: Readonly<Record<TeamId, number>>;
    readonly aiArchetype: AiProfileArchetype;
    readonly turnDigestHex: string;
  }[];
}
