// One Bible video, full screen with the system's own controls.

import { StatusBar, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FloatingBack } from "@/components/ui";

export default function BibleVideo() {
  const { url, title } = useLocalSearchParams<{ url: string; title?: string }>();
  const insets = useSafeAreaInsets();
  const player = useVideoPlayer(url, (p) => {
    p.play();
  });
  return (
    <View style={{ flex: 1, backgroundColor: "#000000", paddingTop: insets.top + 56, paddingBottom: insets.bottom + 16 }}>
      <StatusBar barStyle="light-content" />
      <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls accessibilityLabel={title} />
      <FloatingBack background="#000000" />
    </View>
  );
}
