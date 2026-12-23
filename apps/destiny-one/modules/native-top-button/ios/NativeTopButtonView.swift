import ExpoModulesCore
import SwiftUI

public struct NativeTopButtonItem: Record {
  @Field var id: String = ""
  @Field var title: String = ""
  @Field var symbol: String = ""
  @Field var disabled: Bool = false
  public init() {}
}

public final class NativeTopButtonProps: ExpoSwiftUI.ViewProps {
  /// SF Symbol name. Changing it morphs one symbol into the next.
  @Field var symbol: String = "ellipsis"
  /// Colours the glass, with a white symbol. Nil is plain glass.
  @Field var tint: UIColor?
  @Field var dark: Bool = false
  @Field var label: String = ""
  /// Give a list (it may be empty) to a button that opens Apple's pull-down menu on some screens. With items a
  /// tap opens the menu, and choosing one sends its id to onItemPress; with none a tap is onButtonPress.
  @Field var items: [NativeTopButtonItem]?
  var onButtonPress = EventDispatcher()
  var onItemPress = EventDispatcher()
}

public struct NativeTopButtonView: ExpoSwiftUI.View {
  @ObservedObject public var props: NativeTopButtonProps

  public init(props: NativeTopButtonProps) {
    self.props = props
  }

  public var body: some View {
    if #available(iOS 26.0, *) {
      if props.items != nil {
        MenuButton(props: props)
          .frame(width: 44, height: 44)
      } else {
        plainButton
      }
    }
  }

  @available(iOS 26.0, *)
  private var plainButton: some View {
    Button {
      props.onButtonPress()
    } label: {
      Image(systemName: props.symbol)
        .font(.system(size: 20, weight: .semibold))
        .foregroundStyle(props.tint == nil ? Color.primary : Color.white)
        .contentTransition(.symbolEffect(.replace))
        .frame(width: 44, height: 44)
        .contentShape(Circle())
    }
    .buttonStyle(.plain)
    .glassEffect(.regular.tint(props.tint.map { Color($0) }).interactive(), in: .circle)
    .accessibilityLabel(props.label)
    .environment(\.colorScheme, props.dark ? .dark : .light)
    .animation(.snappy, value: props.symbol)
    .animation(.snappy, value: props.tint)
  }
}

/// UIKit's glass button, which can gain and lose its menu and stay the same button. In SwiftUI a Menu and a
/// Button are different views, so the "..." could not both open a menu and morph into Back.
@available(iOS 26.0, *)
private struct MenuButton: UIViewRepresentable {
  @ObservedObject var props: NativeTopButtonProps

  func makeUIView(context: Context) -> UIButton {
    var config = UIButton.Configuration.glass()
    config.cornerStyle = .capsule
    config.contentInsets = .zero
    config.preferredSymbolConfigurationForImage = UIImage.SymbolConfiguration(pointSize: 20, weight: .semibold, scale: .medium)
    config.symbolContentTransition = UISymbolContentTransition(.replace)
    let button = UIButton(configuration: config)
    button.preferredMenuElementOrder = .fixed
    button.addAction(UIAction { [props] _ in props.onButtonPress() }, for: .primaryActionTriggered)
    return button
  }

  func sizeThatFits(_ proposal: ProposedViewSize, uiView: UIButton, context: Context) -> CGSize? {
    CGSize(width: 44, height: 44)
  }

  func updateUIView(_ button: UIButton, context: Context) {
    button.overrideUserInterfaceStyle = props.dark ? .dark : .light
    button.accessibilityLabel = props.label
    button.configuration?.baseForegroundColor = .label
    button.configuration?.image = UIImage(systemName: props.symbol)

    let items = props.items ?? []
    button.showsMenuAsPrimaryAction = !items.isEmpty
    button.menu = items.isEmpty ? nil : UIMenu(children: items.map { item in
      let id = item.id
      return UIAction(title: item.title, image: UIImage(systemName: item.symbol), attributes: item.disabled ? .disabled : []) { [props] _ in
        props.onItemPress(["id": id])
      }
    })
  }
}
