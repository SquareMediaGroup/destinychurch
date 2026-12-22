import AppIntents
internal import ExpoAppIntents

/// The books of the Bible. The raw values are the ids the app and YouVersion
/// use, and saved shortcuts keep them: never change one. The names and chapter
/// counts match BIBLE_BOOKS in packages/shared (tests/unit/destiny-one-siri.spec.ts checks).
enum BibleBook: String, AppEnum {
  case genesis = "GEN"
  case exodus = "EXO"
  case leviticus = "LEV"
  case numbers = "NUM"
  case deuteronomy = "DEU"
  case joshua = "JOS"
  case judges = "JDG"
  case ruth = "RUT"
  case samuel1 = "1SA"
  case samuel2 = "2SA"
  case kings1 = "1KI"
  case kings2 = "2KI"
  case chronicles1 = "1CH"
  case chronicles2 = "2CH"
  case ezra = "EZR"
  case nehemiah = "NEH"
  case esther = "EST"
  case job = "JOB"
  case psalm = "PSA"
  case proverbs = "PRO"
  case ecclesiastes = "ECC"
  case songOfSongs = "SNG"
  case isaiah = "ISA"
  case jeremiah = "JER"
  case lamentations = "LAM"
  case ezekiel = "EZK"
  case daniel = "DAN"
  case hosea = "HOS"
  case joel = "JOL"
  case amos = "AMO"
  case obadiah = "OBA"
  case jonah = "JON"
  case micah = "MIC"
  case nahum = "NAM"
  case habakkuk = "HAB"
  case zephaniah = "ZEP"
  case haggai = "HAG"
  case zechariah = "ZEC"
  case malachi = "MAL"
  case matthew = "MAT"
  case mark = "MRK"
  case luke = "LUK"
  case john = "JHN"
  case acts = "ACT"
  case romans = "ROM"
  case corinthians1 = "1CO"
  case corinthians2 = "2CO"
  case galatians = "GAL"
  case ephesians = "EPH"
  case philippians = "PHP"
  case colossians = "COL"
  case thessalonians1 = "1TH"
  case thessalonians2 = "2TH"
  case timothy1 = "1TI"
  case timothy2 = "2TI"
  case titus = "TIT"
  case philemon = "PHM"
  case hebrews = "HEB"
  case james = "JAS"
  case peter1 = "1PE"
  case peter2 = "2PE"
  case john1 = "1JN"
  case john2 = "2JN"
  case john3 = "3JN"
  case jude = "JUD"
  case revelation = "REV"

  static let typeDisplayRepresentation: TypeDisplayRepresentation = "Bible book"

  static let caseDisplayRepresentations: [BibleBook: DisplayRepresentation] = [
    .genesis: "Genesis",
    .exodus: "Exodus",
    .leviticus: "Leviticus",
    .numbers: "Numbers",
    .deuteronomy: "Deuteronomy",
    .joshua: "Joshua",
    .judges: "Judges",
    .ruth: "Ruth",
    .samuel1: "1 Samuel",
    .samuel2: "2 Samuel",
    .kings1: "1 Kings",
    .kings2: "2 Kings",
    .chronicles1: "1 Chronicles",
    .chronicles2: "2 Chronicles",
    .ezra: "Ezra",
    .nehemiah: "Nehemiah",
    .esther: "Esther",
    .job: "Job",
    .psalm: "Psalm",
    .proverbs: "Proverbs",
    .ecclesiastes: "Ecclesiastes",
    .songOfSongs: "Song of Songs",
    .isaiah: "Isaiah",
    .jeremiah: "Jeremiah",
    .lamentations: "Lamentations",
    .ezekiel: "Ezekiel",
    .daniel: "Daniel",
    .hosea: "Hosea",
    .joel: "Joel",
    .amos: "Amos",
    .obadiah: "Obadiah",
    .jonah: "Jonah",
    .micah: "Micah",
    .nahum: "Nahum",
    .habakkuk: "Habakkuk",
    .zephaniah: "Zephaniah",
    .haggai: "Haggai",
    .zechariah: "Zechariah",
    .malachi: "Malachi",
    .matthew: "Matthew",
    .mark: "Mark",
    .luke: "Luke",
    .john: "John",
    .acts: "Acts",
    .romans: "Romans",
    .corinthians1: "1 Corinthians",
    .corinthians2: "2 Corinthians",
    .galatians: "Galatians",
    .ephesians: "Ephesians",
    .philippians: "Philippians",
    .colossians: "Colossians",
    .thessalonians1: "1 Thessalonians",
    .thessalonians2: "2 Thessalonians",
    .timothy1: "1 Timothy",
    .timothy2: "2 Timothy",
    .titus: "Titus",
    .philemon: "Philemon",
    .hebrews: "Hebrews",
    .james: "James",
    .peter1: "1 Peter",
    .peter2: "2 Peter",
    .john1: "1 John",
    .john2: "2 John",
    .john3: "3 John",
    .jude: "Jude",
    .revelation: "Revelation",
  ]

  var chapters: Int {
    switch self {
    case .genesis: 50
    case .exodus: 40
    case .leviticus: 27
    case .numbers: 36
    case .deuteronomy: 34
    case .joshua: 24
    case .judges: 21
    case .ruth: 4
    case .samuel1: 31
    case .samuel2: 24
    case .kings1: 22
    case .kings2: 25
    case .chronicles1: 29
    case .chronicles2: 36
    case .ezra: 10
    case .nehemiah: 13
    case .esther: 10
    case .job: 42
    case .psalm: 150
    case .proverbs: 31
    case .ecclesiastes: 12
    case .songOfSongs: 8
    case .isaiah: 66
    case .jeremiah: 52
    case .lamentations: 5
    case .ezekiel: 48
    case .daniel: 12
    case .hosea: 14
    case .joel: 3
    case .amos: 9
    case .obadiah: 1
    case .jonah: 4
    case .micah: 7
    case .nahum: 3
    case .habakkuk: 3
    case .zephaniah: 3
    case .haggai: 2
    case .zechariah: 14
    case .malachi: 4
    case .matthew: 28
    case .mark: 16
    case .luke: 24
    case .john: 21
    case .acts: 28
    case .romans: 16
    case .corinthians1: 16
    case .corinthians2: 13
    case .galatians: 6
    case .ephesians: 6
    case .philippians: 4
    case .colossians: 4
    case .thessalonians1: 5
    case .thessalonians2: 3
    case .timothy1: 6
    case .timothy2: 4
    case .titus: 3
    case .philemon: 1
    case .hebrews: 13
    case .james: 5
    case .peter1: 5
    case .peter2: 3
    case .john1: 5
    case .john2: 1
    case .john3: 1
    case .jude: 1
    case .revelation: 22
    }
  }
}

/// "Play John": asks which chapter, then opens it in the app and starts the audio Bible.
struct PlayBibleChapterIntent: AppIntent {
  static let title: LocalizedStringResource = "Play a Bible chapter"
  static let description = IntentDescription("Opens a chapter in Destiny One and reads it aloud.")
  static let openAppWhenRun = true

  @Parameter(title: "Book", requestValueDialog: "Which book of the Bible?")
  var book: BibleBook

  @Parameter(title: "Chapter", inclusiveRange: (1, 150), requestValueDialog: "Which chapter?")
  var chapter: Int

  static var parameterSummary: some ParameterSummary {
    Summary("Play \(\.$book) chapter \(\.$chapter)")
  }

  func perform() async throws -> some IntentResult {
    // A book of one chapter has nothing to choose.
    let number = book.chapters == 1 ? 1 : chapter
    guard number <= book.chapters else {
      throw $chapter.needsValueError("That book has \(book.chapters) chapters. Which one?")
    }
    await AppIntentDispatcher.shared.dispatch(name: "playChapter", params: ["chapterId": .string("\(book.rawValue).\(number)")])
    return .result()
  }
}
