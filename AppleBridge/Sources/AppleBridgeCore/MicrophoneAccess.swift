import AVFAudio

extension AppleBridge {
    /// Returns whether the app may record from the microphone. The first call shows macOS's prompt
    /// and waits for the answer; later calls return the stored decision at once, which the user can
    /// change in System Settings → Privacy & Security → Microphone.
    public static func requestMicrophoneAccess() async -> Bool {
        await AVAudioApplication.requestRecordPermission()
    }
}
