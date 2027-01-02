// Storage for what someone would miss on a new iPhone and can't get back from
// our server: sermon notes, pinned and favourite chats, saved sermons, how far
// they've listened, and how the app looks.
//
// AsyncStorage keeps itself out of iCloud Backup, and it should stay that way:
// it also holds recent messages, locked chats' and children's included. So
// these few values get a copy in the documents folder, which iCloud Backup
// (and a backup to a computer) does include. When the phone is restored from
// one, AsyncStorage is empty, and each value comes back from its copy the
// first time it's read.
//
// Never use this for messages, sign-ins or anything else from a chat.
//
// Values are kept per member, so they return when that member signs in again,
// and signing out deletes the copy with the original. On Android this is plain
// AsyncStorage: its backup doesn't include these files.

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { AppState, Platform } from "react-native";
import { withCopies, type Copies, type KeyValue } from "@/lib/backupCopies";

const COPY_AFTER_MS = 1500;

const folder = () => new Directory(Paths.document, "backup");
const fileFor = (key: string) => new File(folder(), `${key.replace(/[^A-Za-z0-9._-]/g, "_")}.json`);

const documentCopies: Copies = {
  read(key) {
    const file = fileFor(key);
    return file.exists ? file.textSync() : null;
  },
  write(key, value) {
    if (!folder().exists) folder().create({ intermediates: true });
    const file = fileFor(key);
    // Written beside it, then swapped in, so a backup never catches half a file.
    const next = new File(folder(), `${file.name}.new`);
    next.writeSync(value);
    next.moveSync(file, { overwrite: true });
  },
  remove(key) {
    const file = fileFor(key);
    if (file.exists) file.delete();
  },
};

function iosStorage(): KeyValue {
  const storage = withCopies(AsyncStorage, documentCopies, COPY_AFTER_MS);
  AppState.addEventListener("change", (state) => {
    if (state !== "active") storage.flush();
  });
  return storage;
}

export const backedUpStorage: KeyValue = Platform.OS === "ios" ? iosStorage() : AsyncStorage;

/** What's kept here, by the start of its key. Add to this when something new uses backedUpStorage. */
const KEPT = ["d1.notes.v1.", "d1.noteFolders.v1.", "d1.chatPrefs.v1.", "d1.savedSermons.v1.", "d1.listening.v1.", "d1.appearance.v1"];

/**
 * At launch: copies what's already saved, for every account on the phone.
 * Otherwise notes from before 0.23.15 would have no copy until someone opened them.
 */
export async function copySavedForBackup(): Promise<void> {
  if (Platform.OS !== "ios") return;
  const keys = await AsyncStorage.getAllKeys().catch(() => []);
  for (const key of keys) {
    if (KEPT.some((start) => key.startsWith(start))) await backedUpStorage.getItem(key).catch(() => null); // reading it copies it
  }
}
