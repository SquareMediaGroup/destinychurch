import AppIntents
import SwiftUI
internal import ExpoAppIntents

/// A church event. Its id is the slug the website and the app's event page use.
struct ChurchEventEntity: AppEntity {
  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Event"
  static let defaultQuery = ChurchEventQuery()

  let id: String
  @Property(title: "Name") var name: String
  @Property(title: "Starts") var startsAt: Date
  @Property(title: "Place") var place: String?

  var when: String { ChurchDate.spoken(startsAt) }

  var displayRepresentation: DisplayRepresentation {
    DisplayRepresentation(title: "\(name)", subtitle: "\(when)")
  }

  init?(_ event: ChurchFeed.Event) {
    guard let date = ChurchDate.parse(event.next.startsAt) else { return nil }
    id = event.slug
    name = event.name
    startsAt = date
    place = event.location?.name
  }
}

struct ChurchEventQuery: EntityStringQuery {
  func entities(for identifiers: [String]) async throws -> [ChurchEventEntity] {
    let wanted = Set(identifiers)
    return try await suggestedEntities().filter { wanted.contains($0.id) }
  }

  func entities(matching string: String) async throws -> [ChurchEventEntity] {
    try await suggestedEntities().filter { $0.name.localizedCaseInsensitiveContains(string) }
  }

  func suggestedEntities() async throws -> [ChurchEventEntity] {
    try await ChurchFeed.events().compactMap(ChurchEventEntity.init)
  }
}

/// "What's on?" Says the next few events and lists them, without opening the app.
struct UpcomingEventsIntent: AppIntent {
  static let title: LocalizedStringResource = "What's on"
  static let description = IntentDescription("Says the next few events at church.")

  func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
    let events = Array(try await ChurchEventQuery().suggestedEntities().prefix(3))
    guard !events.isEmpty else {
      return .result(dialog: "Nothing is on the calendar right now.", view: EventList(events: []))
    }
    let spoken = events.map { "\($0.name), \($0.when)" }.joined(separator: ". ")
    return .result(dialog: "Coming up at church. \(spoken).", view: EventList(events: events))
  }
}

struct OpenEventIntent: OpenIntent {
  static let title: LocalizedStringResource = "Open event"
  static let description = IntentDescription("Opens a church event in Destiny One.")

  @Parameter(title: "Event")
  var target: ChurchEventEntity

  static var parameterSummary: some ParameterSummary {
    Summary("Open \(\.$target)")
  }

  init() {}

  init(target: ChurchEventEntity) {
    self.target = target
  }

  func perform() async throws -> some IntentResult {
    await AppIntentDispatcher.shared.dispatch(name: "openEvent", params: ["slug": .string(target.id)])
    return .result()
  }
}

/// The list under Siri's answer. From iOS 17 a tap opens the event in the app.
///
/// It draws its own panel, and picks the panel and the words together. Siri can
/// show a dark card while telling this view it's in light mode (seen on iOS
/// 27.3), which left black words on Siri's dark glass.
private struct EventList: View {
  let events: [ChurchEventEntity]
  @Environment(\.colorScheme) private var scheme

  private var dark: Bool { scheme == .dark }
  private var panel: Color { dark ? Color(white: 0.14) : Color(white: 0.96) }
  private var words: Color { dark ? .white : .black }
  private var quiet: Color { dark ? Color(white: 0.74) : Color(white: 0.36) }

  var body: some View {
    if !events.isEmpty {
      VStack(alignment: .leading, spacing: 14) {
        ForEach(events) { event in
          if #available(iOS 17.0, *) {
            Button(intent: OpenEventIntent(target: event)) { row(event) }
              .buttonStyle(.plain)
          } else {
            row(event)
          }
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(16)
      .background(panel, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
      .padding(12)
    }
  }

  private func row(_ event: ChurchEventEntity) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      Text(event.name).font(.headline).foregroundStyle(words)
      Text([event.when, event.place].compactMap { $0 }.joined(separator: " · "))
        .font(.subheadline)
        .foregroundStyle(quiet)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(Rectangle())
  }
}
