// D5 App icon: the icon Destiny One has on this phone's Home Screen. The mark
// is the same in every one; only what it's made of changes. The phone keeps
// the choice (state/appIcon.ts), and on iPhone says so itself with an alert we
// can't turn off, so this screen adds no message of its own there.

import { useState } from "react";
import { Alert, Image, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RING_GAP, SelectRing, Tick } from "@/components/AppearancePicker";
import { PressableScale } from "@/components/Motion";
import { useScreenWidth } from "@/components/Pane";
import { FloatingBack, LargeTitle, Lead } from "@/components/ui";
import { APP_ICONS, type AppIcon } from "@/lib/appIcons";
import { haptic } from "@/lib/haptics";
import { setAppIcon, useAppIcon } from "@/state/appIcon";
import { appIconFile } from "@/theme/appIconFiles";
import { useTheme } from "@/theme/tokens";

const GAP = 20;
/** How round iOS draws an icon's corners, as a share of its width. */
const CORNER = 0.225;

export default function AppIconScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const current = useAppIcon();
  // The one just tapped, so its ring moves at once rather than when the phone answers.
  const [choosing, setChoosing] = useState<AppIcon | null>(null);
  const shown = choosing ?? current;

  const gridWidth = Math.min(useScreenWidth() - insets.left - insets.right, 900) - 32 - RING_GAP * 2;
  // An even count on a wide screen, so a partly folded iPhone Duo splits the grid at the fold.
  const columns = gridWidth > 560 ? 6 : 3;
  const size = Math.floor((gridWidth - GAP * (columns - 1)) / columns);

  async function choose(next: AppIcon) {
    if (choosing || next.key === current.key) return;
    haptic.selection();
    setChoosing(next);
    try {
      await setAppIcon(next);
    } catch {
      Alert.alert("Couldn't change the icon", "Try again in a moment.");
    }
    setChoosing(null);
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 24, width: "100%", maxWidth: 900, alignSelf: "center" }}>
        <View style={{ gap: 4, paddingHorizontal: 4 }}>
          <LargeTitle>App icon</LargeTitle>
          <Lead style={{ fontSize: 15, lineHeight: 20 }}>
            {Platform.OS === "android" ? "Choose how Destiny One looks on your Home Screen. It can take a few seconds to change, and you may need to add it to your Home Screen again." : "Choose how Destiny One looks on your Home Screen."}
          </Lead>
        </View>

        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: 22, padding: RING_GAP }}>
          {APP_ICONS.map((icon) => {
            const on = icon.key === shown.key;
            const radius = Math.round(size * CORNER);
            return (
              <PressableScale key={icon.key} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${icon.label} icon`} scaleTo={0.94} onPress={() => void choose(icon)} style={{ width: size, gap: 9, alignItems: "center" }}>
                <View style={{ width: size, height: size }}>
                  <Image
                    accessibilityIgnoresInvertColors
                    accessible={false}
                    source={appIconFile(icon.key)}
                    fadeDuration={0}
                    style={{ width: size, height: size, borderRadius: radius, borderWidth: StyleSheet.hairlineWidth, borderColor: t.sep }}
                  />
                  <SelectRing on={on} radius={radius} />
                  {on ? <Tick /> : null}
                </View>
                <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={{ fontSize: 13, fontWeight: on ? "600" : "400", color: on ? t.text : t.muted }}>
                  {icon.label}
                </Text>
              </PressableScale>
            );
          })}
        </View>
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
