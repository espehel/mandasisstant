import Foundation

/// Namespace for the AppleBridge core API.
///
/// Language detection lives here; translation and the microphone permission request land in later
/// phases. This module must stay free of FFI concerns: plain Swift types, async/await, throwing APIs.
public enum AppleBridge {
    public static let version = "0.1.0"
}
