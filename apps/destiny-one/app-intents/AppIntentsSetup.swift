internal import ExpoAppIntents
internal import ExpoModulesCore

/// Connects the Siri shortcuts in this folder to expo-app-intents, which hands
/// what someone asked for to JavaScript (src/components/SiriShortcuts.tsx).
/// Expo finds this module by name: don't rename the class.
final class AppIntentsSetup: Module {
  public func definition() -> ExpoModulesCore.ModuleDefinition {
    Name("AppIntentsSetup")

    OnCreate {
      Task {
        await AppIntentDispatcher.shared.setShortcutsRefreshHandler {
          AppShortcuts.updateAppShortcutParameters()
        }
        AppShortcuts.updateAppShortcutParameters()
      }
    }
  }
}
