// The Chats tab. On a phone it's the chat list. On a wide screen (iPhone Duo
// unfolded) the list is the left pane next to everything (see app/_layout.tsx),
// so this side just says what to do.

import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChatList } from "@/components/ChatList";
import { Icon } from "@/components/Icon";
import { useSplitView } from "@/lib/splitView";
import { useTheme } from "@/theme/tokens";

export default function Chats() {
  const split = useSplitView();
  return split ? <PickAChat /> : <ChatList />;
}

function PickAChat() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: t.bg, paddingRight: insets.right }}>
      <Icon name="chats" size={40} color={t.subtle} />
      <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>Select a chat</Text>
      <Text style={{ fontSize: 15, color: t.muted }}>Pick one from the list to read it here.</Text>
    </View>
  );
}
