# Walid Design Kit — Offline-First Native Android Project (Kotlin + Jetpack Compose)

This directory contains the offline-first native Android Kotlin + Jetpack Compose architecture for **Walid Design Kit**:

- **Zero Mandatory Internet Dependencies**: App startup, Room database persistence, Compose Canvas editor, asset storage (`LocalAssetStorage`), interactive prototype preview (`PrototypePlayerScreen`), and PNG/JPG/SVG/PDF export (`AndroidExporter`) run 100% offline.
- **Non-Destructive Room Migration (`MIGRATION_1_2`)**: Preserves existing projects in `design_projects` while adding `recovery_drafts` for crash recovery.
- **Optional Cloud AI Guard (`AiAssistantRepository` + `NetworkMonitor`)**: Checks `ConnectivityManager` and returns an offline message when internet is unavailable without interrupting the design editor.
- **Release AAB & APK Build Configuration** (`app/build.gradle.kts`, `versionCode = 2`, `versionName = "1.1.0-offline"`).

## Building & Offline Testing Locally

Open `/android` in **Android Studio** with JDK 17 and Android SDK 35 installed, or run:

```bash
# Run unit tests
./gradlew testDebugUnitTest

# Build Debug APK
./gradlew assembleDebug

# Build Release Android App Bundle (AAB)
./gradlew bundleRelease
```
