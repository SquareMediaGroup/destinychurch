// One Bible video, full screen with the system's own controls.

import { useEffect } from "react";
import { Platform, StatusBar, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FloatingBack } from "@/components/ui";
import { releaseSound, takeSound } from "@/lib/sound";

/** Carries on in a small window when you leave the app (iPhone; Android needs a build setting we don't have). */
const PIP = Platform.OS === "ios";

export default function BibleVideo() {
  const { url, title } = useLocalSearchParams<{ url: string; title?: string }>();
  const insets = useSafeAreaInsets();
  const player = useVideoPlayer(url, (p) => {
    p.play();
  });
  useEffect(() => {
    void takeSound(player, () => player.pause());
    return () => releaseSound(player);
  }, [player]);
  return (
    <View style={{ flex: 1, backgroundColor: "#000000", paddingTop: insets.top + 56, paddingBottom: insets.bottom + 16 }}>
      <StatusBar barStyle="light-content" />
      <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls allowsPictureInPicture={PIP} startsPictureInPictureAutomatically={PIP} accessibilityLabel={title} />
      <FloatingBack background="#000000" />
    </View>
  );
}
