import Foundation

/// Namespace for the AppleBridge core API.
///
/// Language detection, translation and the microphone permission request extend it, one file each.
/// This module must stay free of FFI concerns: plain Swift types, async/await, throwing APIs.
public enum AppleBridge {
    public static let version = "0.1.0"
}
