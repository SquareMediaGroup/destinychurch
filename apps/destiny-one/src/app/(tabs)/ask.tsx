// DestinyAI's place in the tab bar (iOS 26). It's a button, not a tab: the bar
// never selects it, and (tabs)/_layout.tsx opens the chat when it's pressed.
// The tab bar needs a route behind every item, so this one leads to Chats.

import { Redirect } from "expo-router";

export default function Ask() {
  return <Redirect href="/chats" />;
}
