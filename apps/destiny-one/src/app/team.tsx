// Meet the team: pastors and leaders, from the website's own list (lib/team.ts).
// Tap someone to read about them.

import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import type { D1TeamPerson } from "@destiny/shared";
import { ChurchInfoPage } from "@/components/ChurchInfoPage";
import { RowCard } from "@/components/ChurchParts";
import { Icon } from "@/components/Icon";
import { Avatar } from "@/components/ui";
import { useTheme } from "@/theme/tokens";

export default function Team() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ChurchInfoPage title="Meet the team">
      {(info) => (
        <RowCard inset={86}>
          {info.team.map((p) => (
            <Person key={p.id} person={p} open={open === p.id} onPress={() => setOpen(open === p.id ? null : p.id)} />
          ))}
        </RowCard>
      )}
    </ChurchInfoPage>
  );
}

function Person({ person: p, open, onPress }: { person: D1TeamPerson; open: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <View>
      <Pressable disabled={!p.bio} onPress={onPress} accessibilityRole={p.bio ? "button" : undefined} accessibilityState={p.bio ? { expanded: open } : undefined} accessibilityLabel={`${p.name}, ${p.role}`} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, padding: 14, backgroundColor: pressed ? t.fill : "transparent" })}>
        {p.photoUrl ? <Image source={{ uri: p.photoUrl }} accessibilityIgnoresInvertColors style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: t.fill }} /> : <Avatar name={p.name} size={58} />}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{p.name}</Text>
          <Text style={{ fontSize: 14, color: t.muted }}>{p.role}</Text>
        </View>
        {p.bio ? <Icon name={open ? "chevronDown" : "chevronRight"} size={14} color={t.subtle} strokeWidth={2.4} /> : null}
      </Pressable>
      {open && p.bio ? <Text style={{ paddingHorizontal: 16, paddingBottom: 16, fontSize: 16, lineHeight: 23, color: t.text }}>{p.bio}</Text> : null}
    </View>
  );
}
