import ExpoModulesCore

public class GlassHeaderModule: Module {
  public func definition() -> ModuleDefinition {
    Name("GlassHeader")
    View(GlassHeaderView.self) {
      Events("onPressButton", "onPressItem")
      Prop("leading") { (view: GlassHeaderView, value: GlassHeaderButton?) in view.leading = value }
      Prop("trailing") { (view: GlassHeaderView, value: [[GlassHeaderButton]]) in view.trailing = value }
      Prop("together") { (view: GlassHeaderView, value: Bool) in view.together = value }
      Prop("dark") { (view: GlassHeaderView, value: Bool) in view.dark = value }
      OnViewDidUpdateProps { (view: GlassHeaderView) in view.show() }
    }
  }
}
