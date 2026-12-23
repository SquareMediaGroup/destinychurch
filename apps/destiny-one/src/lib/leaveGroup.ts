// Leaving a group, asked the same way from the chat's options and its info page.

import { Alert } from "react-native";
import { api } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { removeGroupLocally } from "@/lib/queries";
import { errorMessage } from "@/state/session";

/** Asks first. `left` puts the screen away, before the group goes from the list behind it. */
export function confirmLeaveGroup(group: { id: string; name: string }, left: () => void) {
  Alert.alert(`Leave ${group.name}?`, "You won't get new messages from this group. A leader can add you back. If the group stops meeting the rules, it will pause.", [
    { text: "Cancel", style: "cancel" },
    {
      text: "Leave",
      style: "destructive",
      onPress: () =>
        void api.leaveGroup(group.id).then(
          () => {
            haptic.success();
            left();
            removeGroupLocally(group.id);
          },
          (err) => Alert.alert("Couldn't leave the group", errorMessage(err)),
        ),
    },
  ]);
}
