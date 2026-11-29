// Typed calls to the speech commands in core/src/commands.rs. `invoke` doesn't check command names,
// argument casing or payloads at runtime, so keep this file aligned with the Rust signatures. The
// payload types are generated from Rust by ts-rs (`cargo test export_bindings` in core/).
import { Channel, invoke } from "@tauri-apps/api/core";
import type { ListeningEvent } from "./bindings/ListeningEvent";

export type { Language } from "./bindings/Language";
export type { ListeningEvent };
export type { Transcript } from "./bindings/Transcript";

/** Creates the reusable speech session if needed, without opening the microphone. */
export function createSession(): Promise<void> {
  return invoke("create_session");
}

/**
 * Opens the microphone in the created session and calls `onEvent`, in order, until `stopListening`:
 * when speech starts, with each transcribed segment and its detected language, and when everything
 * heard has been transcribed. Rejects with an error message if listening couldn't start.
 */
export function startListening(onEvent: (event: ListeningEvent) => void): Promise<void> {
  return invoke("start_listening", { onEvent: new Channel<ListeningEvent>(onEvent) });
}

/**
 * Closes the microphone and resolves once the trailing speech has been transcribed and sent.
 * Rejects with an error message if listening failed or wasn't running.
 */
export function stopListening(): Promise<void> {
  return invoke("stop_listening");
}
