// Keeps a folder out of iCloud Backup (modules/backup-exclusion). iPhone only: elsewhere it does nothing.

import { requireOptionalNativeModule } from "expo";

const native = requireOptionalNativeModule<{ exclude(uri: string): void }>("BackupExclusion");

export function excludeFromBackup(uri: string): void {
  try {
    native?.exclude(uri);
  } catch {
    // Still works; it only takes up room in their backup.
  }
}
