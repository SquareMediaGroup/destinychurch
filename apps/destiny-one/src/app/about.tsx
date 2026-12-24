// About (Profile → Support → About): the privacy notice, the terms and the
// Bible copyright notice.

import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openDocument } from "@/components/SafetyNotice";
import { Card, FloatingBack, LargeTitle, Separator, SettingsRow } from "@/components/ui";
import { useTheme } from "@/theme/tokens";

export default function About() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <LargeTitle style={{ paddingHorizontal: 4 }}>About</LargeTitle>
        <Card>
          <SettingsRow icon="doc" label="Privacy notice" onPress={() => openDocument("privacy")} />
          <Separator inset={62} />
          <SettingsRow icon="terms" label="Terms" onPress={() => openDocument("terms")} />
          <Separator inset={62} />
          <SettingsRow icon="docLines" label="Bible copyright" onPress={() => router.push("/bible-copyright")} />
        </Card>
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
