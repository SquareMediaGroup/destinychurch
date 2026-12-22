import AppIntents

/// What people can say to Siri as soon as the app is installed. The same
/// shortcuts show in Spotlight, the Shortcuts app and the Action button.
///
/// Phrases, and the names of the intents and their parameters, are kept by
/// people's saved shortcuts: add new ones, don't rename or remove old ones.
/// Every phrase needs the app's name in it. Apple allows 10 shortcuts.
///
/// Don't add an `@AppIntent(.tool)` intent without reading Apple's "Bringing
/// custom actions and content to Siri": adding one takes all of these away from Siri.
struct AppShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: ChurchServiceIntent(),
      phrases: [
        "When's the next service in \(.applicationName)",
        "When is the next service in \(.applicationName)",
        "What time is church in \(.applicationName)",
        "Is church live in \(.applicationName)",
        "Is church live on \(.applicationName)",
      ],
      shortTitle: "Next service",
      systemImageName: "clock"
    )
    AppShortcut(
      intent: UpcomingEventsIntent(),
      phrases: [
        "What's on in \(.applicationName)",
        "What's on at \(.applicationName)",
        "What's coming up in \(.applicationName)",
        "Show events in \(.applicationName)",
      ],
      shortTitle: "What's on",
      systemImageName: "calendar"
    )
    AppShortcut(
      intent: StartSermonNotesIntent(),
      phrases: [
        "Start sermon notes in \(.applicationName)",
        "Take sermon notes in \(.applicationName)",
        "New sermon note in \(.applicationName)",
      ],
      shortTitle: "Sermon notes",
      systemImageName: "square.and.pencil"
    )
    AppShortcut(
      intent: OpenServingChecklistIntent(),
      phrases: [
        "Open my serving checklist in \(.applicationName)",
        "Open my checklist in \(.applicationName)",
        "Show my serving checklist in \(.applicationName)",
      ],
      shortTitle: "Serving checklist",
      systemImageName: "checklist"
    )
    AppShortcut(
      intent: OpenVerseOfTheDayIntent(),
      phrases: [
        "Open today's verse in \(.applicationName)",
        "Read today's verse in \(.applicationName)",
        "Show the verse of the day in \(.applicationName)",
      ],
      shortTitle: "Verse of the day",
      systemImageName: "book"
    )
    AppShortcut(
      intent: PlayBibleChapterIntent(),
      phrases: [
        "Play \(\.$book) in \(.applicationName)",
        "Listen to \(\.$book) in \(.applicationName)",
        "Play the Bible in \(.applicationName)",
        "Listen to the Bible in \(.applicationName)",
      ],
      shortTitle: "Play the Bible",
      systemImageName: "headphones"
    )
  }
}
