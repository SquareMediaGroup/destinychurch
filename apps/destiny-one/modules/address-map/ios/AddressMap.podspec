Pod::Spec.new do |s|
  s.name           = 'AddressMap'
  s.version        = '1.0.0'
  s.summary        = 'A still Apple map with a pin on an address.'
  s.author         = 'Destiny Church'
  s.homepage       = 'https://destinytees.uk'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MapKit', 'CoreLocation'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
