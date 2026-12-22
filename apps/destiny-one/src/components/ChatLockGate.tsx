// Stands in front of a locked chat until Face ID (or the passcode) says it's
// the phone's owner. Asks once on arrival; if that's cancelled it waits with
// an Unlock button rather than showing anything of the chat.

import { useEffect, useState, type ReactNode } from "react";
import { AppState, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { BackButton, PrimaryButton } from "@/components/ui";
import { useGroupSummary } from "@/state/session";
import { isUnlocked, unlockChat } from "@/state/chatLock";
import { useTheme } from "@/theme/tokens";

export function ChatLockGate({ id, children }: { id: string; children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const summary = useGroupSummary(id)?.group;
  const locked = Boolean(summary?.locked);
  const name = summary?.name ?? "this chat";
  // Asked as if locked, so it's still right if the chat list (or the lock) turns up after this mounts.
  const [open, setOpen] = useState(() => isUnlocked(id, true));
  // Left on screen while the app goes to the background: lock it again, not just the next one opened.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") setOpen(false);
    });
    return () => sub.remove();
  }, []);

  async function unlock() {
    if (await unlockChat(id, name)) setOpen(true);
  }

  useEffect(() => {
    if (locked && !open) void unlockChat(id, name).then((ok) => ok && setOpen(true));
    // Ask once, on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!locked || open) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top }}>
      <View style={{ height: 52, justifyContent: "center", paddingHorizontal: 12 }}>
        <BackButton />
      </View>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 32 }}>
        <Icon name="lock" size={40} color={t.muted} />
        <Text style={{ fontSize: 20, fontWeight: "700", color: t.text, textAlign: "center" }}>{name} is locked</Text>
        <Text style={{ fontSize: 15, color: t.muted, textAlign: "center" }}>Use Face ID or your passcode to open it.</Text>
        <PrimaryButton label="Unlock" onPress={() => void unlock()} style={{ alignSelf: "stretch", marginTop: 12 }} />
      </View>
    </View>
  );
}

/** What a peek at a locked chat shows (from anywhere that offers one). */
export function LockedPeek() {
  const t = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: t.bg, padding: 32 }}>
      <Icon name="lock" size={32} color={t.muted} />
      <Text style={{ fontSize: 16, fontWeight: "600", color: t.muted }}>Locked chat</Text>
    </View>
  );
}
