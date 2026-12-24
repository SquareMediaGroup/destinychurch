// The menu behind choose() on Android, which has no action sheet of its own. An
// alert there shows three buttons at most and drops the rest without saying, so
// this lists every choice. Back, Cancel or a tap outside closes it.

import { useSyncExternalStore } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { choiceMenu, type Choice } from "@/lib/choose";
import { useTheme } from "@/theme/tokens";

export function ChoiceSheet() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const menu = useSyncExternalStore(choiceMenu.subscribe, choiceMenu.get);
  if (!menu) return null;

  const pick = (choice: Choice) => {
    choiceMenu.close();
    choice.run();
  };
  const row = (label: string, color: string, onPress: () => void, weight: "400" | "600" = "400") => (
    <Pressable key={label} accessibilityRole="button" onPress={onPress} android_ripple={{ color: t.fill }} style={{ minHeight: 54, justifyContent: "center", paddingHorizontal: 20, paddingVertical: 12 }}>
      <Text style={{ fontSize: 17, fontWeight: weight, color }}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={choiceMenu.close}>
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={choiceMenu.close} style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.4)" }]} />
        <View
          accessibilityViewIsModal
          style={{ maxHeight: "80%", marginLeft: insets.left, marginRight: insets.right, paddingTop: 12, paddingBottom: insets.bottom + 8, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: t.card, overflow: "hidden" }}
        >
          {menu.title || menu.message ? (
            <View style={{ paddingHorizontal: 20, paddingVertical: 10, gap: 4 }}>
              {menu.title ? <Text accessibilityRole="header" style={{ fontSize: 18, fontWeight: "700", color: t.text }}>{menu.title}</Text> : null}
              {menu.message ? <Text style={{ fontSize: 15, lineHeight: 20, color: t.muted }}>{menu.message}</Text> : null}
            </View>
          ) : null}
          <ScrollView style={{ flexGrow: 0 }}>{menu.choices.map((c) => row(c.label, c.destructive ? (t.dark ? "#FF6B60" : "#C9281E") : t.text, () => pick(c)))}</ScrollView>
          {row("Cancel", t.muted, choiceMenu.close, "600")}
        </View>
      </View>
    </Modal>
  );
}
