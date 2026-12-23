import CoreLocation
import ExpoModulesCore
import MapKit

/// Apple's map around one address, with a pin. It doesn't pan or zoom, so it never fights the chat's scrolling.
/// Only the address is looked up: it never asks for or uses where the person is.
public final class AddressMapView: ExpoView {
  var address = ""
  var label = ""
  let onNotFound = EventDispatcher()

  private let map = MKMapView()
  private let geocoder = CLGeocoder()
  private let pin = MKPointAnnotation()
  private var shown = ""

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    map.isUserInteractionEnabled = false
    map.showsUserLocation = false
    addSubview(map)
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    map.frame = bounds
  }

  func show() {
    pin.title = label
    guard !address.isEmpty, address != shown else { return }
    shown = address
    geocoder.cancelGeocode()
    let wanted = address
    geocoder.geocodeAddressString(wanted) { [weak self] places, _ in
      guard let self, self.shown == wanted else { return }
      guard let spot = places?.first?.location?.coordinate else {
        self.shown = ""
        self.onNotFound()
        return
      }
      self.pin.coordinate = spot
      self.map.setRegion(MKCoordinateRegion(center: spot, latitudinalMeters: 500, longitudinalMeters: 500), animated: false)
      self.map.addAnnotation(self.pin)
    }
  }
}
