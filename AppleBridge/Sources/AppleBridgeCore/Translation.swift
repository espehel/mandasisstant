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
        if await LanguageAvailability().status(from: sourceLanguage, to: targetLanguage)
            == .unsupported
        {
            throw TranslationUnavailable.unsupported(source: source, target: target)
        }
        // Not `.installed` isn't proof the languages are missing: right after translationd starts,
        // it refreshes an asset and briefly reports installed languages as downloading (seen on
        // macOS 26.7), which `status` returns as `.supported`. So the session decides: with
        // `installedSource` it never downloads or asks the user to, and throws `notInstalled` when
        // a language is missing.
        let session = TranslationSession(installedSource: sourceLanguage, target: targetLanguage)
        do {
            return try await session.translate(text).targetText
        } catch TranslationError.notInstalled {
            throw TranslationUnavailable.notDownloaded(source: source, target: target)
        }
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
