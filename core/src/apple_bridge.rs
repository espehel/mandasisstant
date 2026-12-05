//! Safe Rust API over the Swift `AppleBridgeFFI` library, which `build.rs` links via swift-rs.
//! FFI and `unsafe` code stay in this module.

use serde::{Deserialize, Serialize};
use swift_rs::{SRString, autoreleasepool};
use ts_rs::TS;

/// A language the app transcribes and translates. Serialized as the identifier Apple's
/// NaturalLanguage and Translation frameworks use.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, TS)]
#[ts(export)]
pub enum Language {
    #[serde(rename = "en")]
    English,
    #[serde(rename = "zh-Hans")]
    SimplifiedChinese,
}

impl Language {
    /// The `NLLanguage` code the Swift bridge takes, the same as the serde names.
    fn code(self) -> &'static str {
        match self {
            Language::English => "en",
            Language::SimplifiedChinese => "zh-Hans",
        }
    }
}

mod ffi {
    use swift_rs::{Bool, SRObject, SRString, swift};

    /// Mirrors the `TranslationResult` class in FFI.swift, field for field and in order.
    /// `SRObject` places these fields after the `NSObject` header, which only works when the first
    /// field is pointer-aligned, so `text` must stay first.
    #[repr(C)]
    pub struct TranslationResult {
        /// The translation, or the error message when `succeeded` is false.
        pub text: SRString,
        pub succeeded: Bool,
    }

    // Ownership: arguments are only borrowed for the call. swift-rs retains each returned object
    // for Rust and releases it when the `SRString` or `SRObject` drops; the fields of a returned
    // object belong to it, so Rust only borrows them.
    // Threads: `detect_language` is callable from any thread. Callers are plain Rust threads
    // without an autorelease pool, so wrap calls in `autoreleasepool!`.
    swift!(pub fn detect_language(text: &SRString) -> Option<SRString>);
    // Blocks until the translation finishes. Translation answers through the main dispatch
    // queue, so this only returns while the main thread runs the app's event loop; called from
    // the main thread it crashes on a precondition instead of deadlocking.
    swift!(pub fn translate(
        text: &SRString,
        source: &SRString,
        target: &SRString
    ) -> SRObject<TranslationResult>);
    // Blocks until the user answers macOS's permission prompt, which only the first call shows. It
    // waits like `translate`, so never call it from the main thread either.
    swift!(pub fn request_microphone_access() -> Bool);
}

/// Returns the dominant language of `text`, or `None` when it gives no clue, such as digits only.
/// Chinese full-width punctuation counts as Chinese.
pub fn detect_language(text: &str) -> Option<Language> {
    let code = autoreleasepool!({
        let text = SRString::from(text);
        // SAFETY: see the ownership and thread notes in `ffi`.
        unsafe { ffi::detect_language(&text) }
    });
    let language = code.and_then(|code| match code.as_str() {
        "en" => Some(Language::English),
        "zh-Hans" => Some(Language::SimplifiedChinese),
        _ => None,
    });
    // Debug builds only: transcripts are private user content.
    if cfg!(debug_assertions) {
        eprintln!("detect_language({text:?}) -> {language:?}");
    }
    language
}

/// Translates `text` on-device with Apple's Translation framework. Blocks until it finishes, so
/// call it from a blocking thread while the app's event loop runs (see `ffi::translate`). Errs
/// with a message to show the user, such as which languages to download in System Settings.
pub fn translate(text: &str, from: Language, to: Language) -> Result<String, String> {
    autoreleasepool!({
        let text = SRString::from(text);
        let source = SRString::from(from.code());
        let target = SRString::from(to.code());
        // SAFETY: see the ownership and thread notes in `ffi`.
        let result = unsafe { ffi::translate(&text, &source, &target) };
        let message = result.text.as_str().to_owned();
        if result.succeeded {
            Ok(message)
        } else {
            Err(message)
        }
    })
}

/// Returns whether the app may record from the microphone. CoreAudio doesn't report a denied
/// microphone, it delivers silence, so ask before opening it. The first call shows macOS's prompt
/// and blocks until the user answers, so call it from a blocking thread, never the main thread.
pub fn request_microphone_access() -> bool {
    autoreleasepool!({
        // SAFETY: see the ownership and thread notes in `ffi`.
        unsafe { ffi::request_microphone_access() }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_english_and_simplified_chinese() {
        assert_eq!(
            detect_language("How are you doing today?"),
            Some(Language::English)
        );
        assert_eq!(
            detect_language("你今天过得怎么样？"),
            Some(Language::SimplifiedChinese)
        );
    }

    #[test]
    fn returns_none_without_letters() {
        assert_eq!(detect_language("123"), None);
    }

    // `translate` has no test here: libtest blocks the main thread, and Translation answers
    // through the main dispatch queue, so the call would never return. `swift run bridge-test`
    // covers translation itself. `request_microphone_access` has none either: it can show a prompt.
}
