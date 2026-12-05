import { useEffect, useRef, type ReactNode } from "react";
import LanguageText from "./LanguageText";
import type { Session, SessionTranscript, TranscriptTranslation } from "./sessions";
import type { Language } from "./speech";

export type Mic =
  | { kind: "paused" }
  | { kind: "starting" }
  | { kind: "listening" }
  | { kind: "stopping" }
  | { kind: "failed"; message: string };

type SessionScreenProps = {
  session: Session;
  mic: Mic;
  /** The microphone hears speech whose transcript hasn't arrived yet. */
  hearingSpeech: boolean;
  onPlay: () => void;
  onPause: () => void;
  onRetryTranslation: (transcriptId: string) => void;
};

export default function SessionScreen({
  session,
  mic,
  hearingSpeech,
  onPlay,
  onPause,
  onRetryTranslation,
}: SessionScreenProps) {
  const isListening = mic.kind === "listening";
  const isBusy = mic.kind === "starting" || mic.kind === "stopping";
  // Also while stopping, which transcribes the trailing speech. Hidden once the microphone is
  // closed, so a worker that failed before reporting the end can't leave it behind.
  const showsSpeech = hearingSpeech && (isListening || mic.kind === "stopping");
  const transcriptEnd = useRef<HTMLDivElement>(null);

  // Keep the newest transcript, its translation, or the speech indicator in view.
  useEffect(() => {
    transcriptEnd.current?.scrollIntoView({ block: "end" });
  }, [session.transcripts, showsSpeech]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <main className="flex-1 overflow-y-auto rounded-box bg-base-100">
        <div className="mx-auto max-w-5xl px-6 py-8">
          <div aria-live="polite">
            {session.transcripts.length > 0 || showsSpeech ? (
              // Rows share the list's columns (subgrid), so times and texts line up across rows.
              <ol className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-x-6 gap-y-5">
                {session.transcripts.map((transcript) => (
                  <TranscriptRow
                    key={transcript.id}
                    transcript={transcript}
                    sessionStartedAt={session.startedAt}
                    onRetryTranslation={() => onRetryTranslation(transcript.id)}
                  />
                ))}
                {showsSpeech && <SpeechIndicator />}
              </ol>
            ) : (
              <p className="text-center text-base-content/60">
                Speak English or Mandarin. Each sentence appears here with its translation after a
                short pause.
              </p>
            )}
          </div>
          {mic.kind === "failed" && (
            <div role="alert" className="alert alert-error alert-soft mt-6">
              {mic.message}
            </div>
          )}
          <div ref={transcriptEnd} />
        </div>
      </main>

      {/* Sits on the window frame, like the header; with the frame's bottom gutter it's as tall. */}
      <footer className="grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 pt-2">
        <div role="status" className="text-sm">
          <MicStatus mic={mic} />
        </div>
        <button
          type="button"
          className="btn btn-circle btn-primary btn-lg"
          aria-label={isListening ? "Pause" : "Play"}
          disabled={isBusy}
          onClick={isListening ? onPause : onPlay}
        >
          {isListening ? <PauseIcon /> : <PlayIcon />}
        </button>
      </footer>
    </div>
  );
}

/** English on the left, Chinese on the right. */
const columnLanguages: Language[] = ["en", "zh-Hans"];

const rowClass = "col-span-3 grid grid-cols-subgrid items-baseline";
const textClass = "text-xl leading-relaxed";

/** A transcript and its translation side by side, the spoken one marked. */
function TranscriptRow({
  transcript,
  sessionStartedAt,
  onRetryTranslation,
}: {
  transcript: SessionTranscript;
  sessionStartedAt: number;
  onRetryTranslation: () => void;
}) {
  // Clamped because the system clock can be set back during a session.
  const elapsedSeconds = Math.max(
    0,
    Math.floor((transcript.receivedAt - sessionStartedAt) / 1000),
  );

  return (
    <li className={rowClass}>
      <time
        dateTime={`PT${elapsedSeconds}S`}
        className="text-sm text-base-content/50 tabular-nums"
      >
        {formatElapsed(elapsedSeconds)}
      </time>
      {transcript.language === null ? (
        <Side spoken className="col-span-2">
          <p className={textClass}>{transcript.text}</p>
        </Side>
      ) : (
        columnLanguages.map((language) =>
          language === transcript.language ? (
            <Side key={language} spoken>
              <LanguageText language={language} text={transcript.text} className={textClass} />
            </Side>
          ) : (
            <Side key={language} spoken={false}>
              <TranslationText
                language={language}
                translation={transcript.translation}
                onRetry={onRetryTranslation}
              />
            </Side>
          ),
        )
      )}
    </li>
  );
}

/** `mm:ss`, or `h:mm:ss` from an hour on. */
function formatElapsed(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutesAndSeconds = [Math.floor(totalSeconds / 60) % 60, totalSeconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return hours > 0 ? `${hours}:${minutesAndSeconds}` : minutesAndSeconds;
}

function TranslationText({
  language,
  translation,
  onRetry,
}: {
  language: Language;
  translation: TranscriptTranslation;
  onRetry: () => void;
}) {
  switch (translation.kind) {
    case "translating":
      // Hidden from screen readers: the live region announces the translation that replaces it.
      return (
        <span aria-hidden="true" className="loading loading-dots loading-sm text-base-content/40" />
      );
    case "done":
      return <LanguageText language={language} text={translation.text} className={textClass} />;
    case "failed":
      return (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-error">{translation.message}</p>
          <button
            type="button"
            className="btn btn-soft btn-xs"
            aria-label="Retry translation"
            onClick={onRetry}
          >
            Retry
          </button>
        </div>
      );
  }
}

/** One language's side of a row. A small microphone marks the spoken side, the original. */
function Side({
  spoken,
  className = "",
  children,
}: {
  spoken: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`flex items-baseline gap-2 ${className}`}>
      {/* Fixed width keeps both sides' texts aligned, with or without the microphone. */}
      <span className="w-3.5 shrink-0">{spoken && <SpokenIcon />}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Inline placeholder for speech being heard and transcribed, replaced by its transcript. */
function SpeechIndicator() {
  return (
    // Hidden from screen readers: the live region announces the transcript that replaces it.
    <li aria-hidden="true" className={rowClass}>
      <span />
      <Side spoken={false} className="col-span-2">
        <p className={textClass}>
          <span className="loading loading-dots loading-md align-middle text-base-content/40" />
        </p>
      </Side>
    </li>
  );
}

function MicStatus({ mic }: { mic: Mic }) {
  switch (mic.kind) {
    case "starting":
      return (
        <span className="flex items-center gap-2 text-base-content/60">
          <span className="loading loading-spinner loading-xs" aria-hidden="true" />
          Starting…
        </span>
      );
    case "listening":
      return (
        <span className="flex items-center gap-2">
          <span className="status status-error animate-pulse" aria-hidden="true" />
          Listening
        </span>
      );
    case "stopping":
      return (
        <span className="flex items-center gap-2 text-base-content/60">
          <span className="loading loading-spinner loading-xs" aria-hidden="true" />
          Finishing…
        </span>
      );
    case "paused":
    case "failed":
      return <span className="text-base-content/60">Paused</span>;
  }
}

function SpokenIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      role="img"
      className="size-3.5 text-base-content/40"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
    >
      <title>Spoken</title>
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v4" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.53.85l10.4-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5Z" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  );
}
