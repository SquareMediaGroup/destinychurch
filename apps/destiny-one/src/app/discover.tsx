// Discover groups: the same Connect Groups, in the same cards, as the Church tab.
// Above them, when there are any, chats open to new people in the communities you
// are in. Ask to join one with an optional note; a leader approves. Under-18s only
// see chats a safeguarding admin has marked suitable (the server decides, not
// this screen).

import { Alert, Text, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { meetingDayLabel, type D1DiscoverGroup } from "@destiny/shared";
import { ChurchPage, Heading, Pill, Tag } from "@/components/ChurchParts";
import { ConnectGroupList } from "@/components/ConnectGroupList";
import { Card, ErrorState, TextButton } from "@/components/ui";
import { api } from "@/lib/api";
import { plural } from "@/lib/format";
import { useConnectGroups } from "@/lib/queries";
import { queryClient } from "@/lib/queryClient";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

const KEY = ["discover"] as const;

export default function Discover() {
  const chats = useQuery({ queryKey: KEY, queryFn: () => api.discoverGroups(), staleTime: 0 });
  const connect = useConnectGroups();
  const open = chats.data ?? [];
  const failed = chats.isError && !chats.data;
  return (
    <ChurchPage title="Discover groups" lead="Small groups meeting through the week, to make friends and grow in faith together." refresh={() => Promise.all([chats.refetch(), connect.refetch()])}>
      {failed || open.length ? (
        <>
          <View style={{ gap: 10 }}>
            <Heading title="Chats you can join" />
            {failed ? <ErrorState message={errorMessage(chats.error)} onRetry={() => void chats.refetch()} /> : open.map((g) => <ChatCard key={g.groupId} group={g} />)}
          </View>
          <Heading title="Connect Groups" />
        </>
      ) : null}
      <ConnectGroupList />
    </ChurchPage>
  );
}

async function withdraw(g: D1DiscoverGroup) {
  try {
    await api.withdrawJoin(g.groupId);
  } catch (err) {
    Alert.alert("Couldn't cancel the request", errorMessage(err));
  }
  void queryClient.invalidateQueries({ queryKey: KEY });
}

/** Drawn like a Connect Group's card, but it has no page of its own, so asking to join happens here. */
function ChatCard({ group: g }: { group: D1DiscoverGroup }) {
  const t = useTheme();
  const facts = [meetingDayLabel(g.meetingDay), g.meetingArea, plural(g.memberCount, "person", "people"), g.communityName].filter(Boolean).join(" · ");
  return (
    <Card style={{ gap: 6, padding: 16 }}>
      <Text style={{ fontSize: 18, fontWeight: "600", color: t.text }}>{g.name}</Text>
      <Text style={{ fontSize: 15, color: t.muted }}>{facts}</Text>
      {g.blurb ? <Text style={{ fontSize: 15, lineHeight: 20, color: t.text }}>{g.blurb}</Text> : null}
      {g.requestId !== null ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Tag label="Request sent" />
          <TextButton label="Undo" onPress={() => void withdraw(g)} />
        </View>
      ) : g.declinedUntil ? (
        <Text style={{ fontSize: 14, color: t.muted }}>{`You can ask again after ${new Date(g.declinedUntil).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`}</Text>
      ) : (
        <Pill tone="orange" label="Ask to join" accessibilityLabel={`Ask to join ${g.name}`} onPress={() => router.push({ pathname: "/join-request", params: { groupId: g.groupId, name: g.name } })} style={{ marginTop: 6 }} />
      )}
    </Card>
  );
}
