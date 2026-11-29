//! Safe Rust API over the Swift `AppleBridgeFFI` library, which `build.rs` links via swift-rs.
//! FFI and `unsafe` code stay in this module.

use serde::Serialize;
use swift_rs::{SRString, autoreleasepool};
use ts_rs::TS;

/// A language the app transcribes and translates. Serialized as the identifier Apple's
/// NaturalLanguage and Translation frameworks use.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, TS)]
#[ts(export)]
pub enum Language {
    #[serde(rename = "en")]
    English,
    #[serde(rename = "zh-Hans")]
    SimplifiedChinese,
}

mod ffi {
    use swift_rs::{SRString, swift};

    // Ownership: arguments are only borrowed for the call. swift-rs retains each returned object
    // for Rust and releases it when the `SRString` drops.
    // Threads: callable from any thread; Swift creates a fresh recognizer per call. Callers are
    // plain Rust threads without an autorelease pool, so wrap calls in `autoreleasepool!`.
    swift!(pub fn detect_language(text: &SRString) -> Option<SRString>);
}

/// Returns the dominant language of `text`, or `None` when it gives no clue, such as digits only.
/// Chinese full-width punctuation counts as Chinese.
pub fn detect_language(text: &str) -> Option<Language> {
    let code = autoreleasepool!({
        let text = SRString::from(text);
        // SAFETY: see the ownership and thread notes in `ffi`.
        unsafe { ffi::detect_language(&text) }
    })?;
    match code.as_str() {
        "en" => Some(Language::English),
        "zh-Hans" => Some(Language::SimplifiedChinese),
        _ => None,
    }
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
}
