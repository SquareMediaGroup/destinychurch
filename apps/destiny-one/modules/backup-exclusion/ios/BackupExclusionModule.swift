import ExpoModulesCore

/// Keeps a file or folder (and everything in it) out of iCloud and computer backups.
/// For things that can be downloaded again, as Apple asks.
public class BackupExclusionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BackupExclusion")
    Function("exclude") { (url: URL) in
      var url = url
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try url.setResourceValues(values)
    }
  }
}
