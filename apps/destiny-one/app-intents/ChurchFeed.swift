import Foundation

/// What Siri can answer without opening the app: the website's public feeds
/// (`/api/app/v1/live` and `/events`). They need no sign-in, so nothing here
/// touches anyone's account or session.
enum ChurchFeed {
  struct Live: Decodable, Sendable {
    struct Service: Decodable, Sendable {
      let startsAt: String
    }
    let live: Bool
    let title: String?
    let nextService: Service?
  }

  struct Event: Decodable, Sendable {
    struct Occurrence: Decodable, Sendable {
      let startsAt: String
    }
    struct Location: Decodable, Sendable {
      let name: String?
    }
    let slug: String
    let name: String
    let location: Location?
    let next: Occurrence
  }

  private struct Events: Decodable, Sendable {
    let series: [Event]
  }

  /// `status` is "degraded" when the feed behind it (YouTube, ChurchSuite) is down.
  private struct Envelope<T: Decodable & Sendable>: Decodable, Sendable {
    let status: String
    let data: T
  }

  static func live() async throws -> Live {
    try await get("live")
  }

  /// Soonest first.
  static func events() async throws -> [Event] {
    let events: Events = try await get("events")
    return events.series
      .compactMap { event in ChurchDate.parse(event.next.startsAt).map { (event, $0) } }
      .sorted { $0.1 < $1.1 }
      .map(\.0)
  }

  private static func get<T: Decodable & Sendable>(_ path: String) async throws -> T {
    // Set by app.config.js, from the same place the app's own address comes from.
    guard
      let base = Bundle.main.object(forInfoDictionaryKey: "D1ApiBaseUrl") as? String,
      let url = URL(string: "\(base)/api/app/v1/\(path)")
    else { throw ShortcutError.unavailable }

    do {
      let (data, response) = try await URLSession.shared.data(for: URLRequest(url: url, timeoutInterval: 10))
      guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw ShortcutError.unavailable }
      let envelope = try JSONDecoder().decode(Envelope<T>.self, from: data)
      guard envelope.status == "ok" else { throw ShortcutError.unavailable }
      return envelope.data
    } catch is URLError {
      throw ShortcutError.offline
    } catch is DecodingError {
      throw ShortcutError.unavailable
    }
  }
}

/// Said by Siri as it is, so plain words.
enum ShortcutError: Error, CustomLocalizedStringResourceConvertible {
  case offline
  case unavailable

  var localizedStringResource: LocalizedStringResource {
    switch self {
    case .offline: "I couldn't reach Destiny One. Check your internet connection and try again."
    case .unavailable: "That isn't available right now. Try again in a little while."
    }
  }
}

/// Church times are always UK times, wherever the phone is.
enum ChurchDate {
  private static let london = TimeZone(identifier: "Europe/London") ?? .gmt

  static func parse(_ iso: String) -> Date? {
    let formatter = ISO8601DateFormatter()
    if let date = formatter.date(from: iso) { return date }
    formatter.formatOptions.insert(.withFractionalSeconds)
    return formatter.date(from: iso)
  }

  /// "today at 11 am", "tomorrow at 7:30 pm", "Sunday 27 December at 11 am".
  static func spoken(_ date: Date, now: Date = Date()) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = london
    let onTheHour = calendar.component(.minute, from: date) == 0
    let time = format(date, onTheHour ? "h a" : "h:mm a")
    let days = calendar.dateComponents([.day], from: calendar.startOfDay(for: now), to: calendar.startOfDay(for: date)).day
    switch days {
    case 0: return "today at \(time)"
    case 1: return "tomorrow at \(time)"
    default: return "\(format(date, "EEEE d MMMM")) at \(time)"
    }
  }

  private static func format(_ date: Date, _ pattern: String) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_GB")
    formatter.timeZone = london
    formatter.amSymbol = "am"
    formatter.pmSymbol = "pm"
    formatter.dateFormat = pattern
    return formatter.string(from: date)
  }
}
