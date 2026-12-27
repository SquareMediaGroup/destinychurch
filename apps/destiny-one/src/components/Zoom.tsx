// Apple's zoom, where what you tapped grows into the page it opens and the page
// shrinks back into it when you leave (iOS 18 and later). Everywhere else the
// page opens the usual way.
//
//   <ZoomLink href={…}>{(open) => <ZoomFrom><Row onPress={open} /></ZoomFrom>}</ZoomLink>
//
// ZoomFrom goes round what grows: the whole card, or only its picture when the
// page shows the same one. ZoomTo goes round that picture on the page, so the
// one becomes the other.
//
// The router's Link passes its press on by merging props into its child, which
// drops a Pressable's style function and calls it a link to VoiceOver. So it
// gets a stand-in child here, and the real one is handed `open`.

import type { ReactElement, ReactNode } from "react";
import { View } from "react-native";
import { Link, type Href } from "expo-router";

type Open = () => void;

export function ZoomLink({ href, children }: { href: Href; children: (open: Open) => ReactNode }) {
  return (
    <Link href={href} push asChild>
      <Opens>{children}</Opens>
    </Link>
  );
}

/** Takes Link's press (`onPress`, merged in) and none of its other props. */
function Opens({ onPress, children }: { onPress?: Open; children: (open: Open) => ReactNode }) {
  return children(() => onPress?.());
}

/**
 * `radius`: the corners of what's inside, which the page takes on as it shrinks.
 * `background`: for a see-through row on a card, so it takes the card's colour with it.
 */
export function ZoomFrom({ radius, background, children }: { radius?: number; background?: string; children: ReactNode }) {
  return (
    <Link.AppleZoom>
      <View collapsable={false} style={{ borderRadius: radius, backgroundColor: background }}>{children}</View>
    </Link.AppleZoom>
  );
}

export function ZoomTo({ children }: { children: ReactElement }) {
  return <Link.AppleZoomTarget>{children}</Link.AppleZoomTarget>;
}
