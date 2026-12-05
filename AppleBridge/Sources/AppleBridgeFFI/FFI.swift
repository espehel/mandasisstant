import AppleBridgeCore
import Foundation
import NaturalLanguage
import SwiftRs

// @_cdecl entry points called from Rust via swift-rs.
// Keep these thin: convert types, forward to AppleBridgeCore, convert back.

/// Returns the `NLLanguage` code of `text` ("en" or "zh-Hans"), or nil when undetermined.
@_cdecl("detect_language")
public func detectLanguage(text: SRString) -> SRString? {
    AppleBridge.detectLanguage(of: text.toString()).map { SRString($0.rawValue) }
}

/// The outcome of `translate`. Mirrored field for field by `TranslationResult` in
/// core/src/apple_bridge.rs, so keep the two in the same order.
public final class TranslationResult: NSObject {
    /// The translation, or the error message when `succeeded` is false.
    let text: SRString
    let succeeded: Bool

    init(text: String, succeeded: Bool) {
        self.text = SRString(text)
        self.succeeded = succeeded
    }
}

/// Translates `text` between the `NLLanguage` codes `source` and `target` ("en", "zh-Hans").
/// Blocks until the translation finishes.
@_cdecl("translate")
public func translate(text: SRString, source: SRString, target: SRString) -> TranslationResult {
    let text = text.toString()
    let source = NLLanguage(rawValue: source.toString())
    let target = NLLanguage(rawValue: target.toString())
    let result = waitFor { () async -> Result<String, any Error> in
        do {
            return .success(try await AppleBridge.translate(text, from: source, to: target))
        } catch {
            return .failure(error)
        }
    }
    switch result {
    case .success(let translation):
        return TranslationResult(text: translation, succeeded: true)
    case .failure(let error):
        return TranslationResult(text: error.localizedDescription, succeeded: false)
    }
}

/// Returns whether the app may record from the microphone. Blocks until the user answers macOS's
/// prompt, which only the first call shows.
@_cdecl("request_microphone_access")
public func requestMicrophoneAccess() -> Bool {
    waitFor { await AppleBridge.requestMicrophoneAccess() }
}

/// Runs `operation` and blocks the calling thread until it finishes, so async Core functions can
/// back synchronous C entry points.
///
/// Translation answers through the main dispatch queue, so this only finishes while the main
/// thread runs its event loop, as in the app. Blocking the main thread itself would deadlock.
private func waitFor<T: Sendable>(_ operation: @escaping @Sendable () async -> T) -> T {
    dispatchPrecondition(condition: .notOnQueue(.main))
    let box = ResultBox<T>()
    let finished = DispatchSemaphore(value: 0)
    Task {
        box.value = await operation()
        finished.signal()
    }
    finished.wait()
    guard let value = box.value else {
        preconditionFailure("The task signalled before storing its result.")
    }
    return value
}

/// Carries a task's result to the thread waiting for it. The semaphore orders the write before the
/// read, which the compiler can't see, hence `@unchecked Sendable`.
private final class ResultBox<T>: @unchecked Sendable {
    var value: T?
}
