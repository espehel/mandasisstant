import AppleBridgeCore

print("bridge-test: AppleBridgeCore \(AppleBridge.version)")

print("\nLanguage detection:")
for text in [
    "How are you doing today?",
    "你今天过得怎么样？",
    "昨天是 Monday, today is 礼拜二。",
    "123",
] {
    let language = AppleBridge.detectLanguage(of: text)?.rawValue ?? "none"
    print("  \(language)\t\(text)")
}
