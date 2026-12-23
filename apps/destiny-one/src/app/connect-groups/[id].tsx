// One Connect Group. Asking to join puts a request in ChurchSuite for the
// leader, and can be taken back until they answer. The address and the group's
// chat (when a leader has linked one) only show to people in the group.

import { useState } from "react";
import { Alert, Image, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import type { D1ConnectGroupDetail } from "@destiny/shared";
import { ChurchPage, Pill, RowCard, Tag, openMaps } from "@/components/ChurchParts";
import { Icon, type IconName } from "@/components/Icon";
import { ErrorState, SkeletonRows, TextButton } from "@/components/ui";
import { api } from "@/lib/api";
import { useChurchForm } from "@/lib/churchForms";
import { plural } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { invalidateCommunities, keys, useConnectGroup } from "@/lib/queries";
import { errorMessage, useSession } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function ConnectGroupPage() {
  const t = useTheme();
  const { id: param } = useLocalSearchParams<{ id: string }>();
  const id = Number(param) || 0;
  const { data: g, error, refetch } = useConnectGroup(id);

  if (!g) {
    return <ChurchPage>{error ? <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} /> : <SkeletonRows count={4} avatar={0} />}</ChurchPage>;
  }

  const tag = g.mine === "active" ? "Your group" : g.full ? "Full" : g.spaces !== null ? plural(g.spaces, "space") : null;
  return (
    <ChurchPage refresh={() => refetch()} footer={g.mine !== "active" ? <Join group={g} /> : g.chat ? <Chat group={g} chat={g.chat} /> : undefined}>
      {g.imageUrl ? <Image source={{ uri: g.imageUrl }} accessibilityIgnoresInvertColors resizeMode="cover" style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 22, backgroundColor: t.fill }} /> : null}
      <View style={{ gap: 10, paddingHorizontal: 4 }}>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.5} style={{ fontSize: 28, fontWeight: "700", color: t.text }}>{g.name}</Text>
        {tag ? <Tag label={tag} tone={g.full ? "quiet" : "accent"} /> : null}
      </View>
      <RowCard inset={52}>
        <Fact icon="calendar" title={g.when ?? "Ask the leader for the day and time"} />
        <Fact icon="location" title={g.online ? "Online" : (g.address ?? g.area ?? "Meets in person")} body={g.mine === "active" ? null : "You'll get the address once you're in the group"} />
        {g.people ? <Fact icon="people" title={plural(g.people, "person", "people")} /> : null}
        {g.leaders.length ? <Fact icon="person" title={g.leaders.join(" and ")} body={g.leaders.length > 1 ? "Lead this group" : "Leads this group"} /> : null}
      </RowCard>
      {g.address ? <Pill tone="card" icon="location" label="Directions" onPress={() => openMaps(g.address!)} /> : null}
      {g.description ? <Text style={{ paddingHorizontal: 4, fontSize: 16, lineHeight: 23, color: t.text }}>{g.description}</Text> : null}
    </ChurchPage>
  );
}

function Fact({ icon, title, body }: { icon: IconName; title: string; body?: string | null }) {
  const t = useTheme();
  return (
    <View accessible style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 16 }}>
      <Icon name={icon} size={22} color={t.tint} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: "600", color: t.text }}>{title}</Text>
        {body ? <Text style={{ fontSize: 14, color: t.muted }}>{body}</Text> : null}
      </View>
    </View>
  );
}

function Chat({ group: g, chat }: { group: D1ConnectGroupDetail; chat: NonNullable<D1ConnectGroupDetail["chat"]> }) {
  const t = useTheme();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);

  if (chat.state === "ask") return <Text style={{ textAlign: "center", fontSize: 14, lineHeight: 19, color: t.muted }}>This group has a chat. Ask your leader to add you to it.</Text>;
  if (chat.state === "in") return <Pill tone="orange" icon="chats" label="Open the chat" onPress={() => router.push(`/group/${chat.groupId}`)} />;

  async function join() {
    setBusy(true);
    try {
      const { groupId } = await api.joinConnectGroupChat(g.id);
      haptic.success();
      invalidateCommunities();
      router.push(`/group/${groupId}`);
    } catch (err) {
      Alert.alert("Couldn't join the chat", errorMessage(err));
      void client.invalidateQueries({ queryKey: keys.connectGroup(g.id) });
    } finally {
      setBusy(false);
    }
  }
  return <Pill tone="orange" icon="chats" label="Join the chat" busy={busy} onPress={() => void join()} />;
}

function Join({ group: g }: { group: D1ConnectGroupDetail }) {
  const openForm = useChurchForm();
  const t = useTheme();
  const client = useQueryClient();
  const { me } = useSession();
  const [busy, setBusy] = useState(false);

  async function change(work: () => Promise<unknown>, failed: string) {
    setBusy(true);
    try {
      await work();
      haptic.success();
      await Promise.all([client.invalidateQueries({ queryKey: keys.connectGroup(g.id) }), client.invalidateQueries({ queryKey: keys.connectGroups })]);
    } catch (err) {
      Alert.alert(failed, errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const note = (text: string) => <Text style={{ textAlign: "center", fontSize: 14, lineHeight: 19, color: t.muted }}>{text}</Text>;

  if (g.mine === "pending") {
    return (
      <View style={{ minHeight: 50, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 4 }}>
        <Icon name="checkCircle" size={24} color={t.tint} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>Request sent</Text>
          <Text style={{ fontSize: 14, color: t.muted }}>The leader will be in touch</Text>
        </View>
        {busy ? null : <TextButton label="Undo" onPress={() => void change(() => api.undoConnectGroupRequest(g.id), "Couldn't take that back")} />}
      </View>
    );
  }
  if (me && !me.isAdult) return note("If you're under 18, ask a parent or one of our leaders to help you join a group.");
  if (g.open) return <Pill tone="orange" label="Ask to join" busy={busy} onPress={() => void change(() => api.askToJoinConnectGroup(g.id), "Couldn't send your request")} />;
  return (
    <View style={{ gap: 10 }}>
      {note(g.full ? "This group is full at the moment." : "This group doesn't take requests in the app. Tell us about you and we'll match you with a group.")}
      <Pill tone="orange" label="Find me a group" onPress={() => openForm("connect")} />
    </View>
  );
}
