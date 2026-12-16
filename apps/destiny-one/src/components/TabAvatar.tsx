// Your profile picture as a circular tab bar icon.
//
// The system tab bar only takes an image source (or a VectorIcon) for its
// icons, not a React view, so a round <Image> can't be handed to it: it's
// dropped with an "Only VectorIcon is supported" warning and the tab shows
// nothing. Instead we draw the photo clipped to a circle (plus the tint ring
// for the selected state) in an off-screen SVG and snapshot it to a PNG data
// URI, which the tab bar loads like any other image.

import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import Svg, { Circle, ClipPath, Defs, Image as SvgImage } from "react-native-svg";

const PT = 28; // Icon size in points.
const SCALE = 3; // Drawn at @3x so it stays sharp on every iPhone.
const PX = PT * SCALE;
const RING = 2 * SCALE;

type IconSource = { uri: string; width: number; height: number; scale: number };
export type TabAvatarIcons = { default: IconSource; selected: IconSource };

/** Waits between tries when a snapshot doesn't come back, in ms. After the last, the next try is when the app is reopened. */
const RETRY_AFTER = [3000, 6000, 12000, 30000];

/** The photo a signed link points at. The link is new each time `me` is fetched; the photo usually isn't. */
const photoOf = (uri: string) => uri.split("?")[0];

/**
 * Snapshot `uri` as two round tab icons (plain, and with a `ringColor` ring).
 * `icons` is null until both are ready, and the tab shows the person symbol.
 *
 * Each photo is drawn once per tint, not once per link: redrawing on every
 * return to the app risked losing a good icon for nothing. And iOS gives back
 * no image at all when the app is going to the background, so an empty
 * snapshot is never used: it's tried again.
 */
export function useTabAvatar(uri: string | null | undefined, ringColor: string) {
  const photo = uri ? photoOf(uri) : null;
  const key = `${photo}|${ringColor}`;
  const [ready, setReady] = useState<{ key: string; photo: string; icons: TabAvatarIcons } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const halves = useRef<{ key: string; plain?: IconSource; ring?: IconSource }>({ key });

  const pending = !!photo && ready?.key !== key;

  useEffect(() => {
    if (!pending) return;
    const wait = RETRY_AFTER[attempt];
    const id = wait === undefined ? undefined : setTimeout(() => setAttempt((n) => n + 1), wait);
    const sub = AppState.addEventListener("change", (state) => state === "active" && setAttempt((n) => n + 1));
    return () => {
      clearTimeout(id);
      sub.remove();
    };
  }, [pending, attempt]);

  function onSnapshot(half: "plain" | "ring", base64: string) {
    if (!photo) return;
    if (halves.current.key !== key) halves.current = { key };
    halves.current[half] = { uri: `data:image/png;base64,${base64}`, width: PT, height: PT, scale: SCALE };
    const { plain, ring } = halves.current;
    if (!plain || !ring) return;
    setReady({ key, photo, icons: { default: plain, selected: ring } });
    setAttempt(0);
  }

  const renderer =
    uri && pending ? (
      <View pointerEvents="none" style={{ position: "absolute", left: -10000, top: 0 }}>
        <Snapshot key={`plain|${uri}|${attempt}`} uri={uri} onReady={(b) => onSnapshot("plain", b)} />
        <Snapshot key={`${ringColor}|${uri}|${attempt}`} uri={uri} ringColor={ringColor} onReady={(b) => onSnapshot("ring", b)} />
      </View>
    ) : null;

  // While a new tint is drawn the old icons stay up, but only for the same photo: never someone else's.
  return { icons: ready && ready.photo === photo ? ready.icons : null, renderer };
}

function Snapshot({ uri, ringColor, onReady }: { uri: string; ringColor?: string; onReady: (base64: string) => void }) {
  const svg = useRef<Svg>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Only ever after onLoad: a snapshot without the photo is see-through, and the tab would show nothing.
  // onLoad fires just before the bitmap is attached to the native view, so give it a beat.
  function onLoad() {
    timer.current = setTimeout(() => {
      // Typed as always a string, but it's undefined when iOS couldn't draw (the app was leaving the screen).
      svg.current?.toDataURL((base64?: string) => {
        if (base64) onReady(base64);
      });
    }, 100);
  }

  return (
    <Svg ref={svg} width={PX} height={PX} viewBox={`0 0 ${PX} ${PX}`}>
      <Defs>
        <ClipPath id="round">
          <Circle cx={PX / 2} cy={PX / 2} r={PX / 2} />
        </ClipPath>
      </Defs>
      <SvgImage href={{ uri }} width={PX} height={PX} preserveAspectRatio="xMidYMid slice" clipPath="url(#round)" onLoad={onLoad} />
      {ringColor && <Circle cx={PX / 2} cy={PX / 2} r={PX / 2 - RING / 2} stroke={ringColor} strokeWidth={RING} fill="none" />}
    </Svg>
  );
}
