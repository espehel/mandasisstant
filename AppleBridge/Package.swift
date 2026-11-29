// swift-tools-version: 6.2
import PackageDescription

// Deployment target: macOS 26.0. Keep in sync with
//   - core/build.rs            (MACOS_MIN_VERSION, passed to SwiftLinker)
//   - core/tauri.conf.json     (bundle.macOS.minimumSystemVersion)
//   - core/.cargo/config.toml  (MACOSX_DEPLOYMENT_TARGET)
// core/build.rs fails the build if these drift apart.
let package = Package(
    name: "AppleBridge",
    platforms: [.macOS(.v26)],
    products: [
        // Static library linked into the Tauri app by swift-rs (SwiftLinker).
        // The product name must match the name passed to `with_package` in build.rs.
        .library(name: "AppleBridgeFFI", type: .static, targets: ["AppleBridgeFFI"]),
        .executable(name: "bridge-test", targets: ["bridge-test"]),
    ],
    dependencies: [
        // Swift half of swift-rs (SRString etc.). Keep the version identical to the
        // `swift-rs` crate in core/Cargo.toml.
        .package(url: "https://github.com/Brendonovich/swift-rs", exact: "1.0.9"),
    ],
    targets: [
        // Language detection, translation and microphone-permission logic, as a plain Swift API.
        // No FFI concerns.
        .target(name: "AppleBridgeCore"),

        // Thin @_cdecl wrappers: convert types and forward to AppleBridgeCore.
        .target(
            name: "AppleBridgeFFI",
            dependencies: [
                "AppleBridgeCore",
                .product(name: "SwiftRs", package: "swift-rs"),
            ]
        ),

        // CLI that exercises AppleBridgeCore directly, without Tauri.
        .executableTarget(name: "bridge-test", dependencies: ["AppleBridgeCore"]),
    ]
)
