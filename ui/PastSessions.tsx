import { formatStartedAt, hasTranscripts, type Session } from "./sessions";

type PastSessionsProps = {
  sessions: Session[];
  onOpen: (sessionId: string) => void;
};

/** Side menu of saved sessions, beside the welcome and translate screens. */
export default function PastSessions({ sessions, onOpen }: PastSessionsProps) {
  const pastSessions = sessions.filter(hasTranscripts);

  return (
    <nav
      aria-labelledby="past-sessions-heading"
      className="flex w-72 shrink-0 flex-col rounded-box bg-base-100"
    >
      <h2
        id="past-sessions-heading"
        className="px-5 pt-6 pb-2 text-sm font-semibold text-base-content/60"
      >
        Past sessions
      </h2>
      {pastSessions.length > 0 ? (
        <ul className="menu w-full flex-1 flex-nowrap overflow-y-auto">
          {pastSessions.map((session) => (
            <li key={session.id}>
              <button
                type="button"
                className="flex flex-col items-start gap-0.5"
                onClick={() => onOpen(session.id)}
              >
                <span className="font-medium">{formatStartedAt(session)}</span>
                <span
                  lang={session.transcripts[0].language ?? undefined}
                  className="w-full truncate text-base-content/60"
                >
                  {session.transcripts[0].text}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-5 text-sm text-base-content/60">No sessions yet.</p>
      )}
    </nav>
  );
}
