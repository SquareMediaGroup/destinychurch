// DestinyAI's composed layouts (V2): a small screen DestinyAI assembled from
// approved parts, drawn here with our own components and the bubble's own
// colours. The model never supplies colours, sizes, links or code: the server
// already checked the spec (packages/shared/src/destinyOne/composedLayout.ts),
// built the event and sermon cards, and this file only draws what is on the
// list. A part it does not know is simply not drawn.
//
// Buttons never send anything on their own: every one is a tap by the member,
// and RSVPs go through the same API as the event page, with their own session.
// Links and Safari are re-checked at tap time with checkOpenUrl.

import { useState, type ReactNode } from "react";
import { Alert, Linking, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  ACTIONS,
  GIVE_PATH,
  checkOpenUrl,
  parseEventRef,
  siteUrl,
  type D1ComposedLayout,
  type D1EventContent,
  type D1SermonContent,
  type LayoutActionCall,
  type LayoutNode,
} from "@destiny/shared";
import { sermonWatchUrl } from "@/components/SermonPlayer";
import { api } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { keys } from "@/lib/queries";
import { queryClient } from "@/lib/queryClient";
import { errorMessage } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";
import type { CardTone } from "@/components/ChurchCards";

const GAP = { small: 6, medium: 10, large: 16 } as const;

interface Props {
  layout: D1ComposedLayout;
  tone: CardTone;
  /** Draws an event or sermon card the server built (the bubble's own cards). */
  renderCard: (card: D1EventContent | D1SermonContent) => ReactNode;
}

export function ComposedLayout({ layout, tone, renderCard }: Props) {
  const [done, setDone] = useState<Record<string, string>>({});
  return (
    <View accessibilityLabel="Laid out by DestinyAI" style={{ marginTop: 4, gap: GAP.medium }}>
      <Part node={layout.spec.root} layout={layout} tone={tone} renderCard={renderCard} done={done} setDone={setDone} />
    </View>
  );
}

interface PartProps extends Props {
  node: LayoutNode;
  done: Record<string, string>;
  setDone: (next: (cur: Record<string, string>) => Record<string, string>) => void;
}

function Part(p: PartProps): ReactNode {
  const { node, tone } = p;
  const kids = (children: LayoutNode[], path = "") =>
    children.map((c, i) => <Part key={`${path}${i}`} {...p} node={c} />);
  switch (node.type) {
    case "stack":
      return <View style={{ gap: GAP[node.gap ?? "medium"] }}>{kids(node.children)}</View>;
    case "row":
      return <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: GAP[node.gap ?? "small"] }}>{kids(node.children)}</View>;
    case "section":
      return (
        <View style={{ gap: GAP.small }}>
          {node.title ? (
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={{ fontSize: 12, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase", color: tone.soft }}>
              {node.title}
            </Text>
          ) : null}
          {kids(node.children)}
        </View>
      );
    case "divider":
      return <View accessibilityElementsHidden style={{ height: 1, backgroundColor: tone.panel }} />;
    case "heading":
      return (
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={{ fontSize: node.level === 1 ? 20 : 17, fontWeight: "700", letterSpacing: -0.3, color: tone.text }}>
          {node.text}
        </Text>
      );
    case "text":
      return (
        <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 16, lineHeight: 21, fontWeight: node.emphasis === "strong" ? "700" : "400", color: tone.text }}>
          {node.text}
        </Text>
      );
    case "badge":
      return (
        <View style={{ alignSelf: "flex-start", paddingVertical: 3, paddingHorizontal: 10, borderRadius: 11, backgroundColor: tone.panel }}>
          <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 12, fontWeight: "600", color: tone.name }}>
            {node.text}
          </Text>
        </View>
      );
    case "list":
      return (
        <View style={{ gap: 4 }}>
          {node.items.map((item, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={{ fontSize: 16, lineHeight: 21, color: tone.soft, minWidth: 18 }}>{node.ordered ? `${i + 1}.` : "\u2022"}</Text>
              <Text maxFontSizeMultiplier={1.4} style={{ flex: 1, fontSize: 16, lineHeight: 21, color: tone.text }}>
                {item}
              </Text>
            </View>
          ))}
        </View>
      );
    case "table":
      return (
        <View style={{ borderRadius: 12, overflow: "hidden", backgroundColor: tone.panel }}>
          <View accessibilityRole="header" style={{ flexDirection: "row", paddingVertical: 7, paddingHorizontal: 10, gap: 8 }}>
            {node.columns.map((c, i) => (
              <Text key={i} maxFontSizeMultiplier={1.3} style={{ flex: 1, fontSize: 12, fontWeight: "700", color: tone.soft }}>
                {c}
              </Text>
            ))}
          </View>
          {node.rows.map((row, ri) => (
            <View
              key={ri}
              accessible
              accessibilityLabel={row.map((cell, ci) => `${node.columns[ci]}: ${cell}`).join(", ")}
              style={{ flexDirection: "row", paddingVertical: 7, paddingHorizontal: 10, gap: 8, borderTopWidth: 1, borderTopColor: "rgba(128,128,128,0.25)" }}
            >
              {row.map((cell, ci) => (
                <Text key={ci} maxFontSizeMultiplier={1.3} style={{ flex: 1, fontSize: 14, color: tone.text }}>
                  {cell}
                </Text>
              ))}
            </View>
          ))}
        </View>
      );
    case "card": {
      const card = p.layout.cards[node.ref];
      return card && card.kind === node.kind ? <>{p.renderCard(card)}</> : null;
    }
    case "button":
      return <ActionButton label={node.label} action={node.action} {...p} />;
    case "link":
      return (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={node.label}
          hitSlop={6}
          onPress={() => openSite(node.path)}
          style={{ minHeight: 44, justifyContent: "center" }}
        >
          <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 15, fontWeight: "600", color: tone.name, textDecorationLine: "underline" }}>
            {node.label}
          </Text>
        </Pressable>
      );
    default:
      return null;
  }
}

/** Opens a destinytees.uk page, re-checked now. Giving goes to Safari: no payment inside the app. */
function openSite(path: string) {
  const checked = checkOpenUrl(siteUrl(path));
  if (!checked.ok) return;
  if (checked.external) void Linking.openURL(checked.url);
  else void WebBrowser.openBrowserAsync(checked.url);
}

function ActionButton({ label, action, layout, tone, done, setDone }: PartProps & { label: string; action: LayoutActionCall }) {
  const t = useTheme();
  const [busy, setBusy] = useState(false);
  const key = `${action.id}:${action.ref ?? ""}`;
  const saved = done[key];

  async function run() {
    if (busy || !(action.id in ACTIONS)) return;
    const card = action.ref ? layout.cards[action.ref] : undefined;
    try {
      switch (action.id) {
        case "open.event":
          if (card?.kind === "event") router.push({ pathname: "/event/[slug]", params: { slug: card.event.slug, webUrl: card.event.webUrl ?? "" } });
          return;
        case "open.sermon":
          if (card?.kind === "sermon") void WebBrowser.openBrowserAsync(sermonWatchUrl(card.sermon.videoId));
          return;
        case "give.open":
          openSite(GIVE_PATH);
          return;
        case "rsvp.going":
        case "rsvp.maybe": {
          const e = action.ref ? parseEventRef(action.ref) : null;
          if (card?.kind !== "event" || !e) return;
          setBusy(true);
          const status = action.id === "rsvp.going" ? "going" : "maybe";
          await api.rsvp({ seriesKey: card.event.seriesKey, slug: card.event.slug, startsAt: card.event.startsAt, status });
          void queryClient.invalidateQueries({ queryKey: keys.events });
          setDone((cur) => ({ ...cur, [key]: status === "going" ? "Saved: you're going" : "Saved: maybe" }));
          if (status === "going") haptic.success();
        }
      }
    } catch (err) {
      Alert.alert("Couldn't save your answer", errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pressable
      onPress={() => void run()}
      accessibilityRole="button"
      accessibilityLabel={saved ?? label}
      accessibilityState={{ busy }}
      style={({ pressed }) => ({
        minHeight: 44,
        alignSelf: "flex-start",
        justifyContent: "center",
        paddingHorizontal: 18,
        borderRadius: 22,
        backgroundColor: saved ? tone.panel : ORANGE,
        opacity: pressed || busy ? 0.7 : 1,
      })}
    >
      <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 15, fontWeight: "600", color: saved ? tone.text : t.onAccent }}>
        {saved ?? label}
      </Text>
    </Pressable>
  );
}
