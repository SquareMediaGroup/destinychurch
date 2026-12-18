import ExpoModulesCore

public class NativeTopButtonModule: Module {
  public func definition() -> ModuleDefinition {
    Name("NativeTopButton")
    View(NativeTopButtonView.self)
  }
}
