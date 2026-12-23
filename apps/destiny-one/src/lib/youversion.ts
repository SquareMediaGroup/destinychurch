// "Connect YouVersion" went with the Bible tab in 0.22.3. Phones that used it
// still hold a sign-in for it in the Keychain / Keystore, so this clears it.
// Highlights and notes were only ever kept in the member's YouVersion account.

import AsyncStorage from "@react-native-async-storage/async-storage";
import { secureStorage } from "@/lib/secureStorage";

export async function forgetYouVersion(memberId: string): Promise<void> {
  await secureStorage.removeItem(`youversion.${memberId}`).catch(() => undefined);
  // The version and chapters the Bible tab remembered.
  await AsyncStorage.removeItem("d1.bible").catch(() => undefined);
}
