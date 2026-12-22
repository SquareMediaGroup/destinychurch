import AppIntents
internal import ExpoAppIntents

// Shortcuts that need someone's account, so they open the app and leave the
// rest to JavaScript (src/components/SiriShortcuts.tsx), which waits until
// they're signed in. Opening the app means the phone has to be unlocked first.

struct StartSermonNotesIntent: AppIntent {
  static let title: LocalizedStringResource = "Start sermon notes"
  static let description = IntentDescription("Opens Destiny One with a new sermon note, dated today.")
  static let openAppWhenRun = true

  func perform() async throws -> some IntentResult {
    await AppIntentDispatcher.shared.dispatch(name: "startNotes")
    return .result()
  }
}

struct OpenServingChecklistIntent: AppIntent {
  static let title: LocalizedStringResource = "Open serving checklist"
  static let description = IntentDescription("Opens the checklist for when you're next serving, or the list of teams.")
  static let openAppWhenRun = true

  func perform() async throws -> some IntentResult {
    await AppIntentDispatcher.shared.dispatch(name: "openChecklist")
    return .result()
  }
}

struct OpenVerseOfTheDayIntent: AppIntent {
  static let title: LocalizedStringResource = "Open verse of the day"
  static let description = IntentDescription("Opens today's verse in Destiny One.")
  static let openAppWhenRun = true

  func perform() async throws -> some IntentResult {
    await AppIntentDispatcher.shared.dispatch(name: "openVerse")
    return .result()
  }
}
