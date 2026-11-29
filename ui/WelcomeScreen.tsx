import PastSessions from "./PastSessions";
import type { Session } from "./sessions";

type WelcomeScreenProps = {
  sessions: Session[];
  onStart: () => void;
  onOpen: (sessionId: string) => void;
};

export default function WelcomeScreen({ sessions, onStart, onOpen }: WelcomeScreenProps) {
  return (
    <div className="flex min-h-0 flex-1 gap-2">
      <PastSessions sessions={sessions} onOpen={onOpen} />

      <main className="flex flex-1 flex-col items-center justify-center gap-6 rounded-box bg-base-100 p-8">
        <button
          type="button"
          className="btn btn-primary btn-xl h-24 rounded-full px-16 text-3xl shadow-lg"
          onClick={onStart}
        >
          Start session
        </button>
        <p className="max-w-sm text-center text-base-content/60">
          Speak English or Mandarin. Each sentence is transcribed after a short pause.
        </p>
      </main>
    </div>
  );
}
