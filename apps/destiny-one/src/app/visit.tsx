// Plan a visit, from the Church tab: Sunday morning in order, and good to know.

import { Image, Text, View } from "react-native";
import { router } from "expo-router";
import { ChurchInfoPage } from "@/components/ChurchInfoPage";
import { Heading, IconRow, Pill, RowCard, openMaps } from "@/components/ChurchParts";
import { Icon } from "@/components/Icon";
import { useTheme } from "@/theme/tokens";

export default function Visit() {
  const t = useTheme();
  return (
    <ChurchInfoPage title="Plan a visit">
      {(info) => (
        <>
          <Image source={{ uri: info.photos.sunday }} accessibilityIgnoresInvertColors resizeMode="cover" style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: 22, backgroundColor: t.fill }} />
          <View style={{ gap: 2, paddingHorizontal: 4 }}>
            <Text style={{ fontSize: 19, fontWeight: "700", color: t.text }}>{info.venue}</Text>
            <Text style={{ fontSize: 16, lineHeight: 22, color: t.muted }}>{info.address.replace(`${info.venue}, `, "")}</Text>
          </View>
          <Pill tone="orange" icon="location" label="Directions" onPress={() => openMaps(info.address)} />
          <View style={{ gap: 10 }}>
            <Heading title="Sunday morning" />
            <RowCard inset={16}>
              {info.sunday.map((x) => (
                <View key={x.label} accessible style={{ minHeight: 50, flexDirection: "row", alignItems: "center", gap: 16, paddingHorizontal: 16, paddingVertical: 10 }}>
                  <Text maxFontSizeMultiplier={1.6} style={{ minWidth: 74, fontSize: 16, fontWeight: "700", color: t.tint }}>{x.time}</Text>
                  <Text style={{ flex: 1, fontSize: 17, color: t.text }}>{x.label}</Text>
                </View>
              ))}
            </RowCard>
          </View>
          <View style={{ gap: 10 }}>
            <Heading title="Good to know" />
            <RowCard inset={52}>
              {info.goodToKnow.map((x) => (
                <View key={x} style={{ minHeight: 50, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 10 }}>
                  <Icon name="check" size={20} color={t.tint} />
                  <Text style={{ flex: 1, fontSize: 17, color: t.text }}>{x}</Text>
                </View>
              ))}
            </RowCard>
          </View>
          <RowCard>
            <IconRow icon="person" title="I'm new here" body="Tell us you're coming" onPress={() => router.push({ pathname: "/church-form", params: { kind: "new" } })} />
          </RowCard>
        </>
      )}
    </ChurchInfoPage>
  );
}
