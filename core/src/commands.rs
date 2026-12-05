//! Tauri command handlers. They only adapt IPC to the Tauri-independent logic behind them:
//! resolve bundled paths, move blocking work off the async runtime, and turn channels into
//! callbacks. Each command's TypeScript call lives in the matching module in `ui/`.

use std::sync::Arc;

use tauri::async_runtime::{Mutex, spawn_blocking};
use tauri::ipc::Channel;
use tauri::path::BaseDirectory;
use tauri::{AppHandle, Manager, State};

use crate::apple_bridge::{self, Language};
use crate::speech::{ListeningEvent, Session};

// Async callers wait without blocking a runtime thread. The owned guard moves into
// spawn_blocking, keeping create/start/stop serialized until all native work has finished.
pub type SessionState = Arc<Mutex<Option<Session>>>;

/// Bundled from `core/models/` by `bundle.resources` in tauri.conf.json.
const MODELS_DIR: &str = "models";

const MICROPHONE_DENIED: &str = "Microphone access is denied. Allow it in System Settings → \
                                 Privacy & Security → Microphone, then try again.";

/// Creates the reusable speech session without opening the microphone. Repeated calls reuse it.
#[tauri::command]
pub async fn create_session(app: AppHandle, state: State<'_, SessionState>) -> Result<(), String> {
    let mut session = Arc::clone(&state).lock_owned().await;
    if session.is_some() {
        return Ok(());
    }
    let models_dir = app
        .path()
        .resolve(MODELS_DIR, BaseDirectory::Resource)
        .map_err(|e| format!("Couldn't locate the speech models: {e}"))?;
    spawn_blocking(move || {
        *session = Some(Session::new(&models_dir)?);
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Asks for microphone access, then opens the microphone and sends listening events over
/// `on_event`, in order, until `stop_listening`: when speech starts, each transcribed segment with
/// its detected language, and when everything heard has been transcribed.
#[tauri::command]
pub async fn start_listening(
    state: State<'_, SessionState>,
    on_event: Channel<ListeningEvent>,
) -> Result<(), String> {
    let mut session = Arc::clone(&state).lock_owned().await;
    let send_event = move |event| {
        on_event
            .send(event)
            .map_err(|e| format!("Couldn't send a listening event: {e}"))
    };
    spawn_blocking(move || {
        let session = session
            .as_mut()
            .ok_or("Create a speech session before listening.")?;
        if !apple_bridge::request_microphone_access() {
            return Err(MICROPHONE_DENIED.into());
        }
        session.start_listening(send_event)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Closes the microphone and returns once the trailing speech has been transcribed and sent.
#[tauri::command]
pub async fn stop_listening(state: State<'_, SessionState>) -> Result<(), String> {
    let mut session = Arc::clone(&state).lock_owned().await;
    spawn_blocking(move || {
        session
            .as_mut()
            .ok_or("Create a speech session before listening.")?
            .stop_listening()
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Translates `text` on-device from `from` into `to`. Errs with a message to show the user, such as
/// which languages to download in System Settings.
#[tauri::command]
pub async fn translate(text: String, from: Language, to: Language) -> Result<String, String> {
    spawn_blocking(move || apple_bridge::translate(&text, from, to))
        .await
        .map_err(|e| e.to_string())?
}
