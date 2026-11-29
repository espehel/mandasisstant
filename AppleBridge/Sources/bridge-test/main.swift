import AppleBridgeCore
import NaturalLanguage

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

print("\nTranslation:")
for (text, source, target): (String, NLLanguage, NLLanguage) in [
    ("How are you doing today?", .english, .simplifiedChinese),
    ("The train to Shanghai leaves at nine tomorrow morning.", .english, .simplifiedChinese),
    ("你今天过得怎么样？", .simplifiedChinese, .english),
    ("我们明天早上九点坐火车去上海。", .simplifiedChinese, .english),
] {
    let direction = "\(source.rawValue) → \(target.rawValue)"
    do {
        let translation = try await AppleBridge.translate(text, from: source, to: target)
        print("  \(direction)\t\(text)\n  \t\t\(translation)")
    } catch {
        print("  \(direction)\t\(text)\n  \t\terror: \(error.localizedDescription)")
    }
}
