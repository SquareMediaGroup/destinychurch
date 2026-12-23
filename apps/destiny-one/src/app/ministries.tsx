// The church's ministries, from the website's own list (lib/ministries.ts).

import { Image, Text, View } from "react-native";
import { ChurchInfoPage } from "@/components/ChurchInfoPage";
import { Card } from "@/components/ui";
import { useTheme } from "@/theme/tokens";

export default function Ministries() {
  const t = useTheme();
  return (
    <ChurchInfoPage title="Ministries">
      {(info) =>
        info.ministries.map((m) => (
          <Card key={m.id}>
            {m.imageUrl ? <Image source={{ uri: m.imageUrl }} accessibilityIgnoresInvertColors resizeMode="cover" style={{ width: "100%", aspectRatio: 2.2, backgroundColor: t.fill }} /> : null}
            <View accessible style={{ padding: 16, gap: 4 }}>
              <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700", color: t.text }}>{m.title}</Text>
              {m.who || m.when ? <Text style={{ fontSize: 15, fontWeight: "600", color: t.tint }}>{[m.who, m.when].filter(Boolean).join(" · ")}</Text> : null}
              {m.summary ? <Text style={{ fontSize: 15, lineHeight: 21, color: t.muted }}>{m.summary}</Text> : null}
              {m.ledBy ? <Text style={{ fontSize: 14, color: t.muted }}>{`Led by ${m.ledBy}`}</Text> : null}
            </View>
          </Card>
        ))
      }
    </ChurchInfoPage>
  );
}
