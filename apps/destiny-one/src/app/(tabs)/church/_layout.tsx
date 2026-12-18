// A stack of one, so that on iOS 26 the Church tab gets the system navigation
// bar: the large title, and Apple's own progressive blur as content scrolls
// under it (the scroll edge effect). Everywhere else the screen draws its own
// title and blur, and the bar is off.

import { Stack } from "expo-router";
import { liquidGlass } from "@/components/GlassSurface";
import { useTheme } from "@/theme/tokens";

export default function ChurchLayout() {
  const t = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: liquidGlass,
        title: "Church",
        headerTransparent: true,
        headerLargeTitleEnabled: true,
        headerShadowVisible: false,
        headerLargeTitleShadowVisible: false,
        headerTitleStyle: { color: t.text },
        headerLargeTitleStyle: { color: t.text },
        scrollEdgeEffects: { top: "soft" },
        contentStyle: { backgroundColor: t.grouped },
      }}
    />
  );
}
