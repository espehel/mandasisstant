import type { Language } from "./speech";

/** Everything transcribed from "Start session" on, across pauses. */
export type Session = {
  id: string;
  /** Milliseconds since the Unix epoch. */
  startedAt: number;
  transcripts: SessionTranscript[];
};

/** A transcript as its session keeps it, with its translation into the other language. */
export type SessionTranscript = {
  id: string;
  /** When the transcript arrived, in milliseconds since the Unix epoch. */
  receivedAt: number;
  text: string;
} & (
  // Without a detected language, such as digits only, there's nothing to translate from.
  { language: null } | { language: Language; translation: TranscriptTranslation }
);

export type TranscriptTranslation =
  | { kind: "translating" }
  | { kind: "done"; text: string }
  | { kind: "failed"; message: string };

const STORAGE_KEY = "sessions";

const startedAtFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatStartedAt(session: Session) {
  return startedAtFormat.format(session.startedAt);
}

export function hasTranscripts(session: Session) {
  return session.transcripts.length > 0;
}

/** Returns the saved sessions, newest first. Sessions that fail validation are dropped. */
export function loadSessions(): Session[] {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === null) {
    return [];
  }
  // Only saveSessions writes this key.
  const parsed: unknown = JSON.parse(stored);
  return Array.isArray(parsed) ? parsed.filter(isSession).map(failInterruptedTranslations) : [];
}

/** Saves the sessions that have transcripts; throws if storage is full. */
export function saveSessions(sessions: Session[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.filter(hasTranscripts)));
}

/** A translation still running when the app quit never finishes, so it's marked as failed. */
function failInterruptedTranslations(session: Session): Session {
  return {
    ...session,
    transcripts: session.transcripts.map((transcript) =>
      transcript.language !== null && transcript.translation.kind === "translating"
        ? {
            ...transcript,
            translation: { kind: "failed", message: "The app closed before translating this." },
          }
        : transcript,
    ),
  };
}

function isSession(value: unknown): value is Session {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "startedAt" in value &&
    typeof value.startedAt === "number" &&
    "transcripts" in value &&
    Array.isArray(value.transcripts) &&
    value.transcripts.every(isSessionTranscript)
  );
}

function isSessionTranscript(value: unknown): value is SessionTranscript {
  if (
    typeof value !== "object" ||
    value === null ||
    !("id" in value && typeof value.id === "string") ||
    !("receivedAt" in value && typeof value.receivedAt === "number") ||
    !("text" in value && typeof value.text === "string") ||
    !("language" in value)
  ) {
    return false;
  }
  return (
    value.language === null ||
    (isLanguage(value.language) && "translation" in value && isTranslation(value.translation))
  );
}

function isTranslation(value: unknown): value is TranscriptTranslation {
  if (typeof value !== "object" || value === null || !("kind" in value)) {
    return false;
  }
  switch (value.kind) {
    case "translating":
      return true;
    case "done":
      return "text" in value && typeof value.text === "string";
    case "failed":
      return "message" in value && typeof value.message === "string";
    default:
      return false;
  }
}

// Typed as a Record so TypeScript flags this list when a language is added on the Rust side.
const languages: Record<Language, true> = { en: true, "zh-Hans": true };

function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && Object.keys(languages).includes(value);
}
