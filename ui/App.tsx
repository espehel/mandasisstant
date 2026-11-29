import { useEffect, useState } from "react";
import AppHeader from "./AppHeader";
import SessionScreen, { type Mic } from "./SessionScreen";
import TranslateScreen from "./TranslateScreen";
import WelcomeScreen from "./WelcomeScreen";
import { loadSessions, saveSessions, type Session } from "./sessions";
import {
  createSession,
  startListening,
  stopListening,
  type ListeningEvent,
  type Transcript,
} from "./speech";

type View = { kind: "welcome" } | { kind: "translate" } | { kind: "session"; sessionId: string };

export default function App() {
  const [sessions, setSessions] = useState(loadSessions);
  const [view, setView] = useState<View>({ kind: "welcome" });
  // Always refers to the open session: leaving a session closes the microphone first.
  const [mic, setMic] = useState<Mic>({ kind: "paused" });
  // Whether the open session hears speech whose transcript hasn't arrived yet.
  const [hearingSpeech, setHearingSpeech] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const openSession =
    view.kind === "session" ? sessions.find((session) => session.id === view.sessionId) : undefined;

  useEffect(() => {
    try {
      saveSessions(sessions);
      setSaveError(null);
    } catch (error) {
      setSaveError(`Couldn't save sessions: ${String(error)}`);
    }
  }, [sessions]);

  // Appends by id, so the trailing transcript lands in its session even after leaving it.
  function appendTranscript(sessionId: string, transcript: Transcript) {
    setSessions((current) =>
      current.map((session) =>
        session.id === sessionId
          ? { ...session, transcripts: [...session.transcripts, transcript] }
          : session,
      ),
    );
  }

  function handleListeningEvent(sessionId: string, event: ListeningEvent) {
    switch (event.kind) {
      case "speechStarted":
        setHearingSpeech(true);
        break;
      case "transcript":
        appendTranscript(sessionId, { language: event.language, text: event.text });
        break;
      case "speechEnded":
        setHearingSpeech(false);
        break;
    }
  }

  async function listen(sessionId: string) {
    setMic({ kind: "starting" });
    setHearingSpeech(false);
    try {
      await createSession();
      await startListening((event) => handleListeningEvent(sessionId, event));
      setMic({ kind: "listening" });
    } catch (error) {
      setMic({ kind: "failed", message: String(error) });
    }
  }

  /** Returns whether the microphone closed without an error. */
  async function pause() {
    setMic({ kind: "stopping" });
    try {
      await stopListening();
      setMic({ kind: "paused" });
      return true;
    } catch (error) {
      setMic({ kind: "failed", message: String(error) });
      return false;
    }
  }

  async function startSession() {
    const session: Session = { id: crypto.randomUUID(), startedAt: Date.now(), transcripts: [] };
    setSessions((current) => [session, ...current]);
    setView({ kind: "session", sessionId: session.id });
    await listen(session.id);
  }

  async function navigate(next: View) {
    // Leaving a session closes its microphone first. Stay if that fails, so its error remains
    // visible.
    if (mic.kind === "listening" && !(await pause())) {
      return;
    }
    setMic({ kind: "paused" });
    setView(next);
  }

  function openPastSession(sessionId: string) {
    void navigate({ kind: "session", sessionId });
  }

  return (
    // The window frame: the header and the gutters around each screen's sheets.
    <div className="flex h-screen flex-col bg-base-200 px-2 pb-2">
      <AppHeader
        current={view.kind === "welcome" ? "home" : view.kind === "translate" ? "translate" : null}
        session={openSession}
        navigationDisabled={mic.kind === "starting" || mic.kind === "stopping"}
        onHome={() => navigate({ kind: "welcome" })}
        onTranslate={() => navigate({ kind: "translate" })}
      />
      {openSession ? (
        <SessionScreen
          session={openSession}
          mic={mic}
          hearingSpeech={hearingSpeech}
          onPlay={() => listen(openSession.id)}
          onPause={pause}
        />
      ) : view.kind === "translate" ? (
        <TranslateScreen sessions={sessions} onOpenSession={openPastSession} />
      ) : (
        <WelcomeScreen sessions={sessions} onStart={startSession} onOpen={openPastSession} />
      )}
      {saveError && (
        <div className="toast toast-top toast-center">
          <div role="alert" className="alert alert-error">
            {saveError}
          </div>
        </div>
      )}
    </div>
  );
}
