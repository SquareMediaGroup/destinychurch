// Six boxes under one see-through input, for an emailed 6-digit code. The
// current box carries the beam. The input covers the boxes, so VoiceOver finds
// it and reads back what's in it, and it's marked as a one-time code so iOS can
// offer one it has seen (that needs no phone number). Calls onComplete as soon as the sixth digit goes in.
// Each digit pops into its box with a selection tick; a wrong code shakes
// the row.

import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { Pop, Shake } from "@/components/Motion";
import { Beam } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { ORANGE, useTheme } from "@/theme/tokens";

export function CodeBoxes({ code, error, onChange, onComplete }: { code: string; error?: string | null; onChange: (code: string) => void; onComplete: (code: string) => void }) {
  const t = useTheme();
  const [focused, setFocused] = useState(true);
  const current = Math.min(code.length, 5);

  return (
    <Shake trigger={error} style={{ marginTop: 28 }}>
    <View style={{ flexDirection: "row", gap: 8 }}>
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const active = focused && i === current && code.length < 6;
        return (
          <Beam key={i} hidden radius={15} active={active} dim="rgba(245,128,33,0.3)" style={{ flex: 1 }}>
            <View style={{ minHeight: 59, borderRadius: 13.5, backgroundColor: t.field, alignItems: "center", justifyContent: "center", flexDirection: "row" }}>
              <Pop value={code[i] ?? ""}>
                <Text maxFontSizeMultiplier={1.5} style={{ fontSize: 28, fontWeight: "600", color: t.text, fontVariant: ["tabular-nums"] }}>{code[i] ?? ""}</Text>
              </Pop>
              {active ? <View style={{ width: 2, height: 28, borderRadius: 1, backgroundColor: ORANGE }} /> : null}
            </View>
          </Beam>
        );
      })}
      <TextInput
        value={code}
        onChangeText={(v) => {
          const digits = v.replace(/\D/g, "").slice(0, 6);
          if (digits.length > code.length && digits.length < 6) haptic.selection();
          onChange(digits);
          if (digits.length === 6) onComplete(digits);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        maxLength={6}
        autoFocus
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        accessibilityLabel="6-digit code"
        caretHidden
        selectionColor="transparent"
        style={[StyleSheet.absoluteFill, { color: "transparent", fontSize: 28 }]}
      />
    </View>
    </Shake>
  );
}
