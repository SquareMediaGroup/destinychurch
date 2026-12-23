// The church's own ChurchSuite forms (baptism, prayer, serving and so on), opened
// over the app. ChurchSuite's API can't take a form's answers, so its page does.

import * as WebBrowser from "expo-web-browser";
import { Alert } from "react-native";
import { D1_FORMS, type D1FormKind } from "@destiny/shared";
import { useChurchInfo } from "@/lib/queries";

export function openForm(url: string) {
  void WebBrowser.openBrowserAsync(url).catch(() => Alert.alert("Couldn't open the form", "Please try again."));
}

export function useChurchForm(): (kind: D1FormKind) => void {
  // An older server doesn't send them.
  const forms = useChurchInfo().data?.forms;
  return (kind) => openForm(forms?.[kind] ?? D1_FORMS[kind]);
}
