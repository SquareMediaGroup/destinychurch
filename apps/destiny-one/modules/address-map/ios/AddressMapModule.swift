import ExpoModulesCore

public class AddressMapModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AddressMap")
    View(AddressMapView.self) {
      Events("onNotFound")
      Prop("address") { (view: AddressMapView, value: String) in view.address = value }
      Prop("label") { (view: AddressMapView, value: String) in view.label = value }
      Prop("dark") { (view: AddressMapView, value: Bool) in view.overrideUserInterfaceStyle = value ? .dark : .light }
      OnViewDidUpdateProps { (view: AddressMapView) in view.show() }
    }
  }
}
