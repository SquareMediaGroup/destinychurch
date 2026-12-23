// Apple's own map around an address (modules/address-map). A tap opens it in
// Maps, for directions. If the address can't be found, nothing is drawn.

import { requireNativeView } from "expo";
import { useState, type ComponentType } from "react";
import { Pressable, type ViewProps } from "react-native";
import { openMaps } from "@/components/ChurchParts";
import { useTheme } from "@/theme/tokens";
import type { AddressMapProps } from "./AddressMap";

const NativeView = requireNativeView<ViewProps & { address: string; label: string; dark: boolean; onNotFound: () => void }>("AddressMap");

export const AddressMap: ComponentType<AddressMapProps> | null = function AddressMap({ address, label, height }) {
  const t = useTheme();
  const [missing, setMissing] = useState<string | null>(null);
  if (missing === address) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Map of ${label}`} accessibilityHint="Opens Maps for directions" onPress={() => openMaps(address)} style={({ pressed }) => ({ height, backgroundColor: t.fill, opacity: pressed ? 0.8 : 1 })}>
      <NativeView pointerEvents="none" accessibilityElementsHidden style={{ flex: 1 }} address={address} label={label} dark={t.dark} onNotFound={() => setMissing(address)} />
    </Pressable>
  );
};
