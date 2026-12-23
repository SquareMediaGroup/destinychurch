// Courses the church runs. Read more on the website, or tell us you'd like to join.

import { Text, View } from "react-native";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { ChurchInfoPage } from "@/components/ChurchInfoPage";
import { Pill } from "@/components/ChurchParts";
import { Card } from "@/components/ui";
import { openForm } from "@/lib/churchForms";
import { useTheme } from "@/theme/tokens";

export default function Courses() {
  const t = useTheme();
  return (
    <ChurchInfoPage title="Courses">
      {(info) =>
        info.courses.map((c) => (
          <Card key={c.id} style={{ padding: 16, gap: 14 }}>
            <View style={{ gap: 4 }}>
              <Text accessibilityRole="header" style={{ fontSize: 20, fontWeight: "700", color: t.text }}>{c.title}</Text>
              <Text style={{ fontSize: 16, lineHeight: 22, color: t.muted }}>{c.summary}</Text>
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pill label="Read more" accessibilityLabel={`Read more about ${c.title}`} onPress={() => void WebBrowser.openBrowserAsync(c.webUrl)} style={{ flex: 1 }} />
              <Pill tone="orange" label={c.signupUrl ? "Sign up" : "I'm interested"} accessibilityLabel={c.signupUrl ? `Sign up for ${c.title}` : `I'm interested in ${c.title}`} onPress={() => (c.signupUrl ? openForm(c.signupUrl) : router.push({ pathname: "/church-form", params: { kind: "course", about: c.title } }))} style={{ flex: 1 }} />
            </View>
          </Card>
        ))
      }
    </ChurchInfoPage>
  );
}
