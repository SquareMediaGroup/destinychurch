import ExpoModulesCore
import SwiftUI

public struct GlassHeaderItem: Record {
  @Field var id: String = ""
  @Field var title: String = ""
  @Field var symbol: String = ""
  @Field var disabled: Bool = false
  public init() {}
}

public struct GlassHeaderButton: Record {
  @Field var id: String = ""
  /// SF Symbol name.
  @Field var symbol: String = ""
  @Field var label: String = ""
  /// The one that finishes or starts something: orange glass, white symbol.
  @Field var prominent: Bool = false
  @Field var disabled: Bool = false
  /// Rows for Apple's pull-down menu. With none, a tap is onPressButton.
  @Field var items: [GlassHeaderItem] = []
  public init() {}
}

/// The round buttons along the top of every full screen, drawn once above the navigator. As you move between
/// screens the glass morphs from one set to the next: symbols change into each other, a pill splits in two or
/// closes up, and new buttons grow out of their neighbour. Only the buttons take touches, not the gaps.
public final class GlassHeaderView: ExpoView {
  var leading: GlassHeaderButton?
  var trailing: [[GlassHeaderButton]] = []
  /// Both sides together at the right (a folded iPhone Duo, where the title takes the left).
  var together = false
  var dark = false
  let onPressButton = EventDispatcher()
  let onPressItem = EventDispatcher()

  private let model = GlassHeaderModel()
  private var host: UIViewController?

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    backgroundColor = .clear
    guard #available(iOS 26.0, *) else { return }
    model.press = { [weak self] id in self?.onPressButton(["id": id]) }
    model.pick = { [weak self] id in self?.onPressItem(["id": id]) }
    let host = UIHostingController(rootView: GlassHeaderBar(model: model))
    host.view.backgroundColor = .clear
    host.safeAreaRegions = []
    addSubview(host.view)
    self.host = host
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    host?.view.frame = bounds
  }

  func show() {
    host?.overrideUserInterfaceStyle = dark ? .dark : .light
    model.show(leading: leading, trailing: trailing, together: together)
  }

  public override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
    let touched = model.frames(in: bounds).contains { $0.insetBy(dx: -4, dy: -6).contains(point) }
    return touched ? super.hitTest(point, with: event) : nil
  }
}

final class GlassHeaderModel: ObservableObject {
  static let size: CGFloat = 44
  static let gap: CGFloat = 10
  static let margin: CGFloat = 16
  /// A button's width inside a pill of several.
  static let inPill: CGFloat = 47

  struct Item: Identifiable {
    /// Stays the same while one button turns into another.
    let id: Int
    let button: GlassHeaderButton
  }
  struct Group: Identifiable {
    let id: Int
    let items: [Item]
    var width: CGFloat { items.count == 1 ? size : CGFloat(items.count) * inPill }
    var prominent: Bool { items.contains { $0.button.prominent } }
  }

  @Published private(set) var leading: GlassHeaderButton?
  @Published private(set) var groups: [Group] = []
  @Published private(set) var together = false
  var press: (String) -> Void = { _ in }
  var pick: (String) -> Void = { _ in }

  private var next = 0
  private var shown = false

  func show(leading: GlassHeaderButton?, trailing: [[GlassHeaderButton]], together: Bool) {
    let groups = matched(trailing)
    let change = {
      self.leading = leading
      self.groups = groups
      self.together = together
    }
    if shown && !UIAccessibility.isReduceMotionEnabled { withAnimation(.bouncy(duration: 0.5, extraBounce: 0.05), change) } else { change() }
    shown = true
  }

  private func fresh() -> Int {
    next += 1
    return next
  }

  /// Says which of the new buttons each old one becomes. The same button stays itself; the rest pair up from the
  /// right, so "+" turns into search; anything left over is new, and grows out of the glass beside it.
  private func matched(_ trailing: [[GlassHeaderButton]]) -> [Group] {
    var old = groups
    var keys = [Int?](repeating: nil, count: trailing.count)
    for (i, buttons) in trailing.enumerated() {
      let ids = Set(buttons.map(\.id))
      if let j = old.firstIndex(where: { $0.items.contains { ids.contains($0.button.id) } }) { keys[i] = old.remove(at: j).id }
    }
    for i in trailing.indices.reversed() where keys[i] == nil { keys[i] = old.popLast()?.id }

    return trailing.enumerated().map { i, buttons in
      let key = keys[i] ?? fresh()
      var before = groups.first { $0.id == key }?.items ?? []
      var itemKeys = [Int?](repeating: nil, count: buttons.count)
      for (n, b) in buttons.enumerated() {
        if let j = before.firstIndex(where: { $0.button.id == b.id }) { itemKeys[n] = before.remove(at: j).id }
      }
      for n in buttons.indices.reversed() where itemKeys[n] == nil { itemKeys[n] = before.popLast()?.id }
      return Group(id: key, items: buttons.enumerated().map { n, b in Item(id: itemKeys[n] ?? fresh(), button: b) })
    }
  }

  /// Where the buttons are, for touches.
  func frames(in bounds: CGRect) -> [CGRect] {
    let y = (bounds.height - Self.size) / 2
    var x = bounds.width - Self.margin
    var out: [CGRect] = []
    for group in groups.reversed() {
      x -= group.width
      out.append(CGRect(x: x, y: y, width: group.width, height: Self.size))
      x -= Self.gap
    }
    if leading != nil { out.append(CGRect(x: together ? x - Self.size : Self.margin, y: y, width: Self.size, height: Self.size)) }
    return out
  }
}

@available(iOS 26.0, *)
private struct GlassHeaderBar: View {
  @ObservedObject var model: GlassHeaderModel
  @Namespace private var glass

  var body: some View {
    HStack(spacing: GlassHeaderModel.gap) {
      if model.together { Spacer(minLength: 0) }
      if let button = model.leading {
        // Outside the container: it draws its own glass, and inside, VoiceOver lost its place when a Duo unfolded.
        LeadingButton(button: button, press: model.press, pick: model.pick)
          .frame(width: GlassHeaderModel.size, height: GlassHeaderModel.size)
          .transition(.scale(scale: 0.4).combined(with: .opacity))
      }
      if !model.together { Spacer(minLength: 0) }
      GlassEffectContainer(spacing: GlassHeaderModel.gap) {
        HStack(spacing: GlassHeaderModel.gap) {
          ForEach(model.groups) { group in
            HStack(spacing: 0) {
              ForEach(group.items) { item in
                button(item.button, width: group.width / CGFloat(group.items.count))
                  .transition(.scale(scale: 0.4).combined(with: .opacity))
              }
            }
            .glassEffect(.regular.tint(group.prominent ? Self.orange : nil).interactive(), in: .capsule)
            .glassEffectID(group.id, in: glass)
          }
        }
      }
    }
    .padding(.horizontal, GlassHeaderModel.margin)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }

  /// #F58021, as in packages/shared.
  private static let orange = Color(red: 245 / 255, green: 128 / 255, blue: 33 / 255)

  private func button(_ button: GlassHeaderButton, width: CGFloat) -> some View {
    Button {
      model.press(button.id)
    } label: {
      Image(systemName: button.symbol)
        .font(.system(size: 20, weight: .semibold))
        // In the colour, not as an opacity: glass draws its contents solid while it morphs.
        .foregroundStyle((button.prominent ? Color.white : Color.primary).opacity(button.disabled ? 0.35 : 1))
        .contentTransition(.symbolEffect(.replace))
        .frame(width: width, height: GlassHeaderModel.size)
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .disabled(button.disabled)
    .accessibilityLabel(button.label)
  }
}

/// UIKit's glass button, which can gain and lose its menu and stay the same button. In SwiftUI a Menu and a
/// Button are different views, so the "..." on Chats could not both open a menu and morph into Back.
@available(iOS 26.0, *)
private struct LeadingButton: UIViewRepresentable {
  let button: GlassHeaderButton
  let press: (String) -> Void
  let pick: (String) -> Void

  final class Coordinator {
    var tap: () -> Void = {}
  }
  func makeCoordinator() -> Coordinator { Coordinator() }

  func makeUIView(context: Context) -> UIButton {
    var config = UIButton.Configuration.glass()
    config.cornerStyle = .capsule
    config.contentInsets = .zero
    config.preferredSymbolConfigurationForImage = UIImage.SymbolConfiguration(pointSize: 20, weight: .semibold, scale: .medium)
    config.symbolContentTransition = UISymbolContentTransition(.replace)
    let view = UIButton(configuration: config)
    view.preferredMenuElementOrder = .fixed
    let coordinator = context.coordinator
    view.addAction(UIAction { _ in coordinator.tap() }, for: .primaryActionTriggered)
    return view
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView: UIButton, context: Context) -> CGSize? {
    CGSize(width: GlassHeaderModel.size, height: GlassHeaderModel.size)
  }

  func updateUIView(_ view: UIButton, context: Context) {
    let (id, press, pick) = (button.id, press, pick)
    context.coordinator.tap = { press(id) }
    view.accessibilityLabel = button.label
    view.configuration?.baseForegroundColor = .label
    view.configuration?.image = UIImage(systemName: button.symbol)
    view.showsMenuAsPrimaryAction = !button.items.isEmpty
    view.menu = button.items.isEmpty ? nil : UIMenu(children: button.items.map { item in
      UIAction(title: item.title, image: UIImage(systemName: item.symbol), attributes: item.disabled ? .disabled : []) { _ in pick(item.id) }
    })
  }
}
