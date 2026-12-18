import ExpoModulesCore
import SwiftUI

public final class NativeTopButtonProps: ExpoSwiftUI.ViewProps {
  /// SF Symbol name. Changing it morphs one symbol into the next.
  @Field var symbol: String = "ellipsis"
  /// Colours the glass, with a white symbol. Nil is plain glass.
  @Field var tint: UIColor?
  @Field var dark: Bool = false
  @Field var label: String = ""
  var onButtonPress = EventDispatcher()
}

public struct NativeTopButtonView: ExpoSwiftUI.View {
  @ObservedObject public var props: NativeTopButtonProps

  public init(props: NativeTopButtonProps) {
    self.props = props
  }

  public var body: some View {
    if #available(iOS 26.0, *) {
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
}
