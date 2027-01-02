// The podcast player, from the mini-player: artwork, a bar to move through it,
// skip back 15 and on 30 seconds, speed, sleep timer, download and notes.

import { useEffect, useRef, useState } from "react";
import { Alert, Image, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Redirect, router } from "expo-router";
import { Chips } from "@/components/ChurchParts";
import { Icon, type IconName } from "@/components/Icon";
import { PressableScale } from "@/components/Motion";
import { usePageSheetPadding } from "@/components/Sheet";
import { ModalHeader } from "@/components/ui";
import { playClock, shortDay } from "@/lib/format";
import { downloadEpisode, removeEpisode, useDownloads } from "@/lib/podcastDownloads";
import { useOpenNote } from "@/lib/useNoteFor";
import { SPEEDS, player, usePlayer } from "@/state/player";
import { ORANGE, useTheme } from "@/theme/tokens";

const SLEEP = [
  { value: "off", label: "Off" },
  { value: "15", label: "15 min" },
  { value: "30", label: "30 min" },
  { value: "45", label: "45 min" },
  { value: "60", label: "1 hour" },
] as const;

export default function Player() {
  const t = useTheme();
  const padding = usePageSheetPadding();
  const { width, height } = useWindowDimensions();
  const { episode, playing, loading, failed, position, duration, speed, sleep } = usePlayer();
  const downloads = useDownloads();
  const [panel, setPanel] = useState<"speed" | "sleep" | null>(null);
  const openNote = useOpenNote(episode?.videoId ?? null, episode?.title ?? "");

  // Opened by a link with nothing playing. This can be the app's first screen, when `router` isn't ready yet.
  const [nothing] = useState(!episode);
  // Stopped from somewhere else (signed out, say): there's nothing to show.
  useEffect(() => {
    if (!episode && !nothing && router.canGoBack()) router.back();
  }, [episode, nothing]);
  if (!episode && nothing) return <Redirect href="/church" />;
  if (!episode) return <View style={{ flex: 1, backgroundColor: t.grouped }} />;

  // Smaller on a short screen (a folding phone), so the buttons under it all fit.
  const art = Math.min(width - 88, height * (height < 760 ? 0.27 : 0.36), 340);
  const held = downloads.get(episode.id);
  const download = () => {
    if (held === "working") return;
    if (held === "done") {
      Alert.alert("Remove this download?", "You can still listen to it online.", [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => removeEpisode(episode.id) },
      ]);
    } else void downloadEpisode(episode).catch(() => Alert.alert("Couldn't download", "Check your connection and try again."));
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped, ...padding }}>
      <ModalHeader title="Destiny Church podcast" />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "space-evenly", gap: 22, paddingHorizontal: 12, paddingVertical: 12 }}>
        {episode.imageUrl ? (
          <View style={[{ alignSelf: "center", borderRadius: 26 }, t.shadow]}>
            <Image source={{ uri: episode.imageUrl }} accessibilityIgnoresInvertColors style={{ width: art, height: art, borderRadius: 26, backgroundColor: t.fill }} />
          </View>
        ) : null}
        <View style={{ gap: 4 }}>
          <Text accessibilityRole="header" numberOfLines={3} maxFontSizeMultiplier={1.4} style={{ textAlign: "center", fontSize: 24, fontWeight: "700", color: t.text }}>{episode.title}</Text>
          <Text style={{ textAlign: "center", fontSize: 16, color: t.muted }}>{[episode.speaker, shortDay(episode.publishedAt)].filter(Boolean).join(" · ")}</Text>
          {failed ? <Text accessibilityLiveRegion="polite" style={{ marginTop: 6, textAlign: "center", fontSize: 15, color: t.tint }}>Couldn&apos;t play this. Check your connection, then tap play.</Text> : null}
        </View>
        <Scrubber position={position} duration={duration} />
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 30 }}>
          <Skip icon="skipBack" seconds={-15} label="Back 15 seconds" />
          <PressableScale onPress={() => player.toggle()} accessibilityRole="button" accessibilityLabel={playing ? "Pause" : "Play"} accessibilityState={{ busy: loading }} scaleTo={0.94}>
            <View style={{ width: 80, height: 80, borderRadius: 40, paddingLeft: playing ? 0 : 4, backgroundColor: ORANGE, alignItems: "center", justifyContent: "center", opacity: loading && !failed ? 0.6 : 1 }}>
              <Icon name={playing ? "pause" : "play"} size={36} color={t.onAccent} strokeWidth={playing ? 3 : 2.2} />
            </View>
          </PressableScale>
          <Skip icon="skipForward" seconds={30} label="Forward 30 seconds" />
        </View>
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: "row" }}>
            <Tool icon={null} text={`${speed}×`} label="Speed" on={panel === "speed" || speed !== 1} onPress={() => setPanel(panel === "speed" ? null : "speed")} />
            <Tool icon="moon" label={typeof sleep === "number" ? `${sleep} min` : "Sleep"} on={panel === "sleep" || sleep !== null} onPress={() => setPanel(panel === "sleep" ? null : "sleep")} />
            <Tool icon={held === "done" ? "check" : "download"} label={held === "done" ? "Downloaded" : held ? "Downloading" : "Download"} on={!!held} onPress={download} />
            <Tool icon="pencil" label="Notes" on={false} onPress={() => { router.back(); openNote(); }} />
          </View>
          <View style={{ minHeight: 44, paddingHorizontal: 16 }}>
            {panel === "speed" ? <Chips label="Speed" options={SPEEDS.map((s) => ({ value: String(s), label: `${s}×` }))} value={String(speed)} onChange={(v) => player.setSpeed(Number(v))} /> : null}
            {panel === "sleep" ? <Chips label="Stop playing after" options={SLEEP} value={(sleep === null ? "off" : String(sleep)) as (typeof SLEEP)[number]["value"]} onChange={(v) => player.setSleep(v === "off" ? null : Number(v))} /> : null}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function Skip({ icon, seconds, label }: { icon: IconName; seconds: number; label: string }) {
  const t = useTheme();
  return (
    <PressableScale onPress={() => player.skip(seconds)} accessibilityRole="button" accessibilityLabel={label} scaleTo={0.92}>
      <View style={{ width: 60, height: 64, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={36} color={t.text} strokeWidth={1.7} />
        <Text allowFontScaling={false} style={{ fontSize: 13, fontWeight: "700", color: t.text }}>{Math.abs(seconds)}</Text>
      </View>
    </PressableScale>
  );
}

function Tool({ icon, text, label, on, onPress }: { icon: IconName | null; text?: string; label: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  const color = on ? t.tint : t.text;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={text ? `${label}, ${text}` : label} style={({ pressed }) => ({ flex: 1, minHeight: 56, alignItems: "center", justifyContent: "center", gap: 4, opacity: pressed ? 0.6 : 1 })}>
      {icon ? <Icon name={icon} size={22} color={color} /> : <Text allowFontScaling={false} style={{ height: 24, fontSize: 18, lineHeight: 24, fontWeight: "700", color }}>{text}</Text>}
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontSize: 12, color: on ? t.tint : t.muted }}>{label}</Text>
    </Pressable>
  );
}

/** Drag or tap to move. It only seeks when you let go, so a drag doesn't stutter the sound. */
function Scrubber({ position, duration }: { position: number; duration: number }) {
  const t = useTheme();
  const [drag, setDrag] = useState<number | null>(null);
  const [width, setWidth] = useState(1);
  /** Where the touch began: along the bar, and on the page. */
  const start = useRef({ x: 0, page: 0 });
  const at = (pageX: number) => Math.max(0, Math.min(1, (start.current.x + pageX - start.current.page) / width)) * duration;
  const shown = drag ?? position;
  const part = duration ? Math.min(1, shown / duration) : 0;
  return (
    <View style={{ gap: 2 }}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width || 1)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          start.current = { x: e.nativeEvent.locationX, page: e.nativeEvent.pageX };
          setDrag(at(e.nativeEvent.pageX));
        }}
        onResponderMove={(e) => setDrag(at(e.nativeEvent.pageX))}
        onResponderRelease={(e) => {
          player.seek(at(e.nativeEvent.pageX));
          setDrag(null);
        }}
        onResponderTerminate={() => setDrag(null)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Position"
        accessibilityValue={{ text: `${playClock(shown)} of ${playClock(duration)}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => player.skip(e.nativeEvent.actionName === "increment" ? 30 : -15)}
        style={{ height: 44, justifyContent: "center" }}
      >
        <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: t.fill2 }}>
          <View style={{ height: 6, borderRadius: 3, width: `${part * 100}%`, backgroundColor: ORANGE }} />
        </View>
        <View pointerEvents="none" style={{ position: "absolute", left: `${part * 100}%`, marginLeft: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: ORANGE, transform: [{ scale: drag === null ? 1 : 1.35 }] }} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontSize: 13, color: t.muted, fontVariant: ["tabular-nums"] }}>{playClock(shown)}</Text>
        <Text style={{ fontSize: 13, color: t.muted, fontVariant: ["tabular-nums"] }}>{`-${playClock(duration - shown)}`}</Text>
      </View>
    </View>
  );
}
