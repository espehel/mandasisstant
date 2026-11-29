import AppleBridgeCore
import SwiftRs

// @_cdecl entry points called from Rust via swift-rs.
// Keep these thin: convert types, forward to AppleBridgeCore, convert back.

/// Returns the `NLLanguage` code of `text` ("en" or "zh-Hans"), or nil when undetermined.
@_cdecl("detect_language")
public func detectLanguage(text: SRString) -> SRString? {
    AppleBridge.detectLanguage(of: text.toString()).map { SRString($0.rawValue) }
}
