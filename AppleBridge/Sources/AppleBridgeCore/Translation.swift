import Foundation
import NaturalLanguage
import Translation

extension AppleBridge {
    /// Translates `text` on-device from `source` to `target`.
    ///
    /// Takes `NLLanguage`, like `detectLanguage` returns, because its raw value keeps the script
    /// ("zh-Hans"): a `Locale.Language` reports "zh", and System Settings lists Chinese
    /// (Simplified) and (Traditional) separately.
    ///
    /// Throws `TranslationUnavailable` when the pair isn't supported or its languages aren't
    /// downloaded, so the caller can point the user to System Settings instead of starting a
    /// download, and Translation's own errors otherwise.
    public static func translate(
        _ text: String,
        from source: NLLanguage,
        to target: NLLanguage
    ) async throws -> String {
        let sourceLanguage = Locale.Language(identifier: source.rawValue)
        let targetLanguage = Locale.Language(identifier: target.rawValue)
        switch await LanguageAvailability().status(from: sourceLanguage, to: targetLanguage) {
        case .installed:
            break
        case .supported:
            throw TranslationUnavailable.notDownloaded(source: source, target: target)
        case .unsupported:
            throw TranslationUnavailable.unsupported(source: source, target: target)
        @unknown default:
            // A status added after macOS 26: let the session report whatever stops it.
            break
        }
        // `installedSource` never downloads or asks the user to; a missing language throws.
        let session = TranslationSession(installedSource: sourceLanguage, target: targetLanguage)
        return try await session.translate(text).targetText
    }
}

/// Why a language pair can't be translated on this Mac.
public enum TranslationUnavailable: LocalizedError {
    case notDownloaded(source: NLLanguage, target: NLLanguage)
    case unsupported(source: NLLanguage, target: NLLanguage)

    public var errorDescription: String? {
        switch self {
        case let .notDownloaded(source, target):
            "Translating from \(source.name) to \(target.name) needs both languages on this Mac. "
                + "Download them in System Settings → General → Language & Region → "
                + "Translation Languages, then try again."
        case let .unsupported(source, target):
            "Translating from \(source.name) to \(target.name) isn't supported."
        }
    }
}

extension NLLanguage {
    /// The language's name in the user's language, such as "Chinese, Simplified" for zh-Hans.
    fileprivate var name: String {
        Locale.current.localizedString(forIdentifier: rawValue) ?? rawValue
    }
}
