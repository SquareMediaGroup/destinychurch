import AppIntents

/// "When's the next service?" and "Is church live?": one answer covers both.
/// Runs without opening the app.
struct ChurchServiceIntent: AppIntent {
  static let title: LocalizedStringResource = "Next service"
  static let description = IntentDescription("Says when the next Sunday service is, or that church is live now.")

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let church = try await ChurchFeed.live()
    if church.live {
      if let title = church.title, !title.isEmpty {
        return .result(dialog: "Church is live now: \(title).")
      }
      return .result(dialog: "Church is live now.")
    }
    guard let startsAt = church.nextService?.startsAt, let date = ChurchDate.parse(startsAt) else {
      throw ShortcutError.unavailable
    }
    return .result(dialog: "Church isn't live right now. The next service is \(ChurchDate.spoken(date)).")
  }
}
