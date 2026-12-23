// Find a Connect Group: ChurchSuite's small groups, mine first, then the ones
// taking people. Tap one for its page, where you can ask to join.

import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import type { D1ConnectGroup } from "@destiny/shared";
import { Chips, ChurchPage, Tag } from "@/components/ChurchParts";
import { Icon } from "@/components/Icon";
import { PressableScale } from "@/components/Motion";
import { Card, EmptyState, ErrorState, SkeletonRows } from "@/components/ui";
import { plural } from "@/lib/format";
import { useConnectGroups } from "@/lib/queries";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

type When = "any" | "daytime" | "evening" | "online";
const WHEN = [
  { value: "any", label: "Any" },
  { value: "daytime", label: "Daytime" },
  { value: "evening", label: "Evening" },
  { value: "online", label: "Online" },
] as const;

export default function ConnectGroups() {
  const { data, error, refetch } = useConnectGroups();
  const [when, setWhen] = useState<When>("any");
  // Online only shows when a group meets online: none may.
  const options = WHEN.filter((o) => o.value !== "online" || data?.groups.some((g) => g.online));
  const groups = data?.groups.filter((g) => when === "any" || (when === "online" ? g.online : g.timeOfDay === when));
  return (
    <ChurchPage title="Connect Groups" lead="Small groups meeting through the week, to make friends and grow in faith together." refresh={() => refetch()}>
      <Chips label="When" options={options} value={when} onChange={setWhen} />
      {groups ? (
        groups.length ? (
          <View style={{ gap: 10 }}>
            {groups.map((g) => (
              <GroupCard key={g.id} group={g} />
            ))}
          </View>
        ) : (
          <EmptyState title="No groups like that" body="Some groups haven't set a time yet. Try Any to see them all." />
        )
      ) : error ? (
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : (
        <SkeletonRows count={5} avatar={0} />
      )}
    </ChurchPage>
  );
}

function status(g: D1ConnectGroup): { label: string; tone: "accent" | "quiet" } | null {
  if (g.mine === "active") return { label: "Your group", tone: "accent" };
  if (g.mine === "pending") return { label: "Request sent", tone: "accent" };
  if (g.full) return { label: "Full", tone: "quiet" };
  if (g.spaces !== null) return { label: plural(g.spaces, "space"), tone: "accent" };
  return g.open ? { label: "Open to new people", tone: "accent" } : null;
}

function GroupCard({ group: g }: { group: D1ConnectGroup }) {
  const t = useTheme();
  const tag = status(g);
  const facts = [g.when, g.online ? "Online" : g.area, g.people ? plural(g.people, "person", "people") : null].filter(Boolean).join(" · ");
  return (
    <PressableScale onPress={() => router.push({ pathname: "/connect-groups/[id]", params: { id: String(g.id) } })} accessibilityRole="button" accessibilityLabel={[g.name, facts, tag?.label].filter(Boolean).join(". ")} scaleTo={0.98}>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 16 }}>
        <View style={{ flex: 1, gap: 6 }}>
          <Text style={{ fontSize: 18, fontWeight: "600", color: t.text }}>{g.name}</Text>
          {facts ? <Text style={{ fontSize: 15, color: t.muted }}>{facts}</Text> : null}
          {tag ? <Tag label={tag.label} tone={tag.tone} /> : null}
        </View>
        <Icon name="chevronRight" size={14} color={t.subtle} strokeWidth={2.4} />
      </Card>
    </PressableScale>
  );
}
