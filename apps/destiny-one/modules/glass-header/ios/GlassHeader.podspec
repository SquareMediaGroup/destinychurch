Pod::Spec.new do |s|
  s.name           = 'GlassHeader'
  s.version        = '1.0.0'
  s.summary        = 'The Liquid Glass buttons along the top, which morph from screen to screen.'
  s.author         = 'Destiny Church'
  s.homepage       = 'https://destinytees.uk'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
