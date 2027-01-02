export type Locale = "es" | "en";

export type Theme = "system" | "light" | "dark";

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  slug: string;
  hasPassword: boolean;
  birthDate: string | null;
  exerciseLocale: Locale;
  interfaceLocale: Locale;
  theme: Theme;
  newsOpened: string[];
  newsSeen: string[];
}

export interface BodyMeasurement {
  date: string;
  weightKg: number | null;
  bodyFatPct: number | null;
  heightCm: number | null;
}

export interface Equipment {
  id: string;
  name: string;
}

export interface Exercise {
  id: string;
  name: string;
  slug: string;
  createdById?: string | null;
  searchNames?: string[];
  description?: string;
  createdAt?: string;
}

export interface Workout {
  id: string;
  sessionId?: string | null;
  exerciseId: string;
  exercise: {
    id: string;
    name: string;
  };
  equipmentId?: string | null;
  equipment?: Equipment | null;
  weight: number | null;
  reps: number | null;
  durationSec?: number | null;
  routineId?: string | null;
  routine?: { name: string } | null;
  setType?: SetType;
  step?: number | null;
  opinion?: string;
  createdAt: string;
}

export interface SessionInfo {
  id: string;
  startedAt: string;
  endedAt: string;
  timeZone: string;
  routine: { id: string; name: string } | null;
}

export interface SessionSummary extends SessionInfo {
  sets: number;
}

export interface SessionPage {
  sessions: SessionSummary[];
  next: string | null;
  first: string | null;
  total: number | null;
}

export interface ExerciseSessionPage {
  sessions: (SessionInfo & { sets: Workout[] })[];
  next: string | null;
}

export interface WeightRepsBlock {
  kind: "weight_reps";
  sets: number | null;
  reps: number | null;
  repsMax: number | null;
}

export interface RepsBlock {
  kind: "reps";
  sets: number | null;
  reps: number | null;
  repsMax: number | null;
}

export interface TimeBlock {
  kind: "time";
  sets: number | null;
  durationSec: number | null;
}

export interface WarmupBlock {
  kind: "warmup";
  sets: number | null;
  reps: number | null;
}

export interface RampStep {
  reps: number | null;
  pct: number | null;
}

export interface RampBlock {
  kind: "ramp";
  steps: RampStep[];
}

export type RoutineBlock =
  WeightRepsBlock | RepsBlock | TimeBlock | WarmupBlock | RampBlock;

export type SetType = "WORKING" | "WARMUP" | "RAMP";

export interface RoutineItem {
  id?: string;
  exerciseId: string;
  exercise: {
    id: string;
    name: string;
  };
  equipmentId?: string | null;
  position: number;
  blocks: RoutineBlock[];
}

export interface Routine {
  id: string;
  name: string;
  programId: string | null;
  items: RoutineItem[];
  createdAt: string;
}

export interface Program {
  id: string;
  name: string;
  routines: Routine[];
  createdAt: string;
}

export type PublicationKind = "ROUTINE" | "PROGRAM";

export interface PublicationRoutine {
  id: string;
  name: string;
  position: number;
  items: RoutineItem[];
}

export interface Publication {
  id: string;
  kind: PublicationKind;
  slug: string;
  name: string;
  description: string | null;
  publishedAt: string;
  routines: PublicationRoutine[];
}

export type ExploreTab = "routines" | "programs" | "mine";
export type ExploreSort = "likes" | "copies" | "recent";

export interface ExploreSocial {
  author: { username: string; slug: string };
  likeCount: number;
  copyCount: number;
  likedByMe: boolean;
  isMine: boolean;
}

export type ExploreListItem = Omit<Publication, "routines"> &
  ExploreSocial & {
    routines: { name: string; exerciseCount: number }[];
  };

export type ExploreDetail = Publication & ExploreSocial;

export interface CopiedRoutine {
  routine: Routine;
}

export interface CopiedProgram {
  program: Program;
  activated: boolean;
}

export interface ActiveProgram {
  program: Program | null;
  nextRoutineId: string | null;
}

export interface ExerciseSession {
  date: string;
  free: boolean;
  equipmentId: string | null;
  equipment: string | null;
  sets: {
    weight: number | null;
    reps: number | null;
    durationSec: number | null;
  }[];
}

export interface EquipmentSheet {
  equipmentId: string | null;
  streak: number | null;
  suggestion: "up" | "down" | null;
  last: {
    date: string;
    sets: {
      setType: SetType;
      step: number | null;
      weight: number | null;
      reps: number | null;
      durationSec: number | null;
    }[];
  };
  sessions: ExerciseSession[];
}

export interface ProgressPoint {
  at: string;
  value: number;
  weight: number | null;
  reps: number | null;
}

export interface ExerciseProgress {
  exercise: { id: string; name: string };
  equipment: Equipment | null;
  measure: "weight_reps" | "reps" | "time";
  sessions: number;
  avgWeight: number | null;
  avgReps: number | null;
  avgDurationSec: number | null;
  points: ProgressPoint[];
}

export interface ProgressReport {
  first: string | null;
  exercises: ExerciseProgress[];
}

export interface TrainingSheet {
  exerciseId: string;
  equipmentId: string | null;
  byEquipment: EquipmentSheet[];
}

export interface RoutineSheet {
  routineId: string;
  items: (TrainingSheet & { position: number })[];
}
