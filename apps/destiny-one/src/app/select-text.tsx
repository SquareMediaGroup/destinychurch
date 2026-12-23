// Select text (from a message's menu): the message on its own, where part of it
// can be selected, copied, looked up or translated with the phone's own menu.
// It can't be done in the bubble: that already has a press-and-hold menu.
//
// Params: groupId, messageId.

import { TextInput, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { withChatLock } from "@/components/ChatLockGate";
import { EmptyState, ModalForm, ModalHeader } from "@/components/ui";
import { useMessages } from "@/lib/queries";
import { useTheme } from "@/theme/tokens";

export default withChatLock(SelectText);

function SelectText() {
  const t = useTheme();
  const { groupId, messageId } = useLocalSearchParams<{ groupId: string; messageId: string }>();
  const body = useMessages(groupId).data?.messages.find((m) => m.id === Number(messageId))?.body;
  return (
    <ModalForm>
      <ModalHeader title="Select text" />
      {body ? (
        <View style={{ flex: 1, marginTop: 14, borderRadius: 22, backgroundColor: t.card, paddingHorizontal: 16, paddingVertical: 8 }}>
          <TextInput
            value={body}
            multiline
            editable={false}
            dataDetectorTypes="all"
            accessibilityLabel="Message"
            style={{ flex: 1, fontSize: 18, lineHeight: 25, color: t.text, textAlignVertical: "top" }}
          />
        </View>
      ) : (
        <EmptyState title="This message isn't here any more" />
      )}
    </ModalForm>
  );
}
