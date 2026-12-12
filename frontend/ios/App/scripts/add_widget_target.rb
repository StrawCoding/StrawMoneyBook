# 冪等：替 App.xcodeproj 加入 StrawMoneyWidget（WidgetKit Extension）、嵌入 App、掛 App Group entitlements 與 Swift 檔。
# 用法：cd frontend/ios/App && ruby scripts/add_widget_target.rb
require 'xcodeproj'

proj_path = File.expand_path('../App.xcodeproj', __dir__)
project = Xcodeproj::Project.open(proj_path)
app = project.targets.find { |t| t.name == 'App' } or abort 'App target not found'
bundle_id = 'com.strawcoding.strawmoneybook'
ext_name = 'StrawMoneyWidget'

# App 本體：entitlements + 新 Swift 檔
app_group = project.main_group.find_subpath('App', false)
%w[HomeWidgetPlugin.swift MainViewController.swift NativeUIPlugin.swift FileSharePlugin.swift NativeNavPlugin.swift].each do |f|
  next if app_group.files.any? { |r| r.path == f }
  app.add_file_references([app_group.new_file(f)])
end
unless app_group.files.any? { |r| r.path == 'App.entitlements' }
  app_group.new_file('App.entitlements')
end
app.build_configurations.each do |c|
  c.build_settings['CODE_SIGN_ENTITLEMENTS'] = 'App/App.entitlements'
end

if project.targets.any? { |t| t.name == ext_name }
  project.save
  puts "#{ext_name} already present; app files ensured"
  exit 0
end

ext = project.new_target(:app_extension, ext_name, :ios, '16.0')
group = project.main_group.new_group(ext_name, ext_name)
swift = group.new_file('StrawMoneyWidget.swift')
group.new_file('Info.plist')
group.new_file("#{ext_name}.entitlements")
ext.add_file_references([swift])

ext.build_configurations.each do |c|
  s = c.build_settings
  s['PRODUCT_BUNDLE_IDENTIFIER'] = "#{bundle_id}.widget"
  s['INFOPLIST_FILE'] = "#{ext_name}/Info.plist"
  s['CODE_SIGN_ENTITLEMENTS'] = "#{ext_name}/#{ext_name}.entitlements"
  s['SWIFT_VERSION'] = '5.0'
  s['TARGETED_DEVICE_FAMILY'] = '1,2'
  s['IPHONEOS_DEPLOYMENT_TARGET'] = '16.0'
  s['PRODUCT_NAME'] = '$(TARGET_NAME)'
  s['SKIP_INSTALL'] = 'YES'
  s['LD_RUNPATH_SEARCH_PATHS'] = '$(inherited) @executable_path/Frameworks @executable_path/../../Frameworks'
  s['MARKETING_VERSION'] = '1.0'
  s['CURRENT_PROJECT_VERSION'] = '1'
  s['GENERATE_INFOPLIST_FILE'] = 'NO'
  s['CODE_SIGN_STYLE'] = 'Automatic'
end

# 嵌入 App（Embed Foundation Extensions）並建立依賴
app.add_dependency(ext)
embed = app.copy_files_build_phases.find { |p| p.name == 'Embed Foundation Extensions' } ||
        app.new_copy_files_build_phase('Embed Foundation Extensions')
embed.symbol_dst_subfolder_spec = :plug_ins
bf = embed.add_file_reference(ext.product_reference, true)
bf.settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }

project.save
puts "added #{ext_name}"
