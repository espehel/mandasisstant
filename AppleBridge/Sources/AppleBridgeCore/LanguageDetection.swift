import NaturalLanguage

extension AppleBridge {
    /// Returns the dominant language of `text`, restricted to English and Simplified Chinese, or
    /// `nil` when the text gives no clue, such as digits or punctuation only.
    public static func detectLanguage(of text: String) -> NLLanguage? {
        // Recognizers aren't documented as thread-safe, and they're cheap, so each call gets one.
        let recognizer = NLLanguageRecognizer()
        recognizer.languageConstraints = [.english, .simplifiedChinese]
        recognizer.processString(text)
        guard let language = recognizer.dominantLanguage, language != .undetermined else {
            return nil
        }
        return language
    }
}
