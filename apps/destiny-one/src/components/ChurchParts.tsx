// The pieces the Church tab and its pages are made of (the 0.23 design):
// section headings, round-ended buttons, icon rows, date tiles, tags, and a
// page frame with the floating back button.

import { Children, Fragment, type ReactNode } from "react";
import { ActivityIndicator, Image, Linking, Platform, Pressable, RefreshControl, ScrollView, Text, View, type ScrollViewProps, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as WebBrowser from "expo-web-browser";
import { Icon, type IconName } from "@/components/Icon";
import { PressableScale } from "@/components/Motion";
import { HEADER_LIFT } from "@/components/ScreenInsets";
import { Card, FloatingBack, LargeTitle, TextButton } from "@/components/ui";
import { config } from "@/lib/config";
import { usePullRefresh } from "@/lib/usePullRefresh";
import { INK, ORANGE, useTheme } from "@/theme/tokens";

/** The dark cards' colour, the same in light and dark. */
export const NIGHT = "#15191D";
export const ON_PHOTO_SOFT = "rgba(255,255,255,0.88)";

export const openMaps = (place: string) =>
  void Linking.openURL(Platform.OS === "ios" ? `https://maps.apple.com/?q=${encodeURIComponent(place)}` : `geo:0,0?q=${encodeURIComponent(place)}`).catch(() => undefined);

/** One of our calendar files: the phone offers to add it, with no calendar permission needed. */
export const openIcs = (path: string) => void WebBrowser.openBrowserAsync(`${config.apiBaseUrl}${path}`);

export function Heading({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  const t = useTheme();
  return (
    <View style={{ minHeight: 34, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 }}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={{ flexShrink: 1, fontSize: 22, fontWeight: "700", color: t.text }}>
        {title}
      </Text>
      {action ? <TextButton label={action.label} onPress={action.onPress} /> : null}
    </View>
  );
}

type PillTone = "orange" | "white" | "clear" | "soft" | "card";

/** A round-ended button. `clear` sits on photos and dark cards, `card` and `soft` on the page. */
export function Pill({ label, icon, tone = "soft", snug, onPress, busy, disabled, accessibilityLabel, style }: { label: string; icon?: IconName; tone?: PillTone; /** Less room inside and only as wide as its share of the words, for two in a row with long labels. */ snug?: boolean; onPress: () => void; busy?: boolean; disabled?: boolean; accessibilityLabel?: string; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const look = { orange: [ORANGE, INK], white: ["#FFFFFF", INK], clear: ["rgba(255,255,255,0.2)", "#FFFFFF"], soft: [t.fill2, t.text], card: [t.card, t.text] }[tone];
  const off = !!(busy || disabled);
  return (
    <PressableScale onPress={onPress} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: off, busy: !!busy }} accessibilityLabel={accessibilityLabel ?? label} scaleTo={0.97} style={{ flexGrow: 1 }} wrapStyle={[snug && { flexGrow: 1, flexShrink: 1 }, style]}>
      <View style={{ flexGrow: 1, minHeight: 46, borderRadius: 23, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: snug ? 6 : 8, paddingHorizontal: snug ? 10 : 14, paddingVertical: 8, backgroundColor: look[0], opacity: disabled ? 0.45 : 1 }}>
        {busy ? <ActivityIndicator color={look[1]} /> : icon ? <Icon name={icon} size={18} color={look[1]} /> : null}
        <Text maxFontSizeMultiplier={1.4} style={{ flexShrink: 1, textAlign: "center", fontSize: 16, fontWeight: "600", color: look[1] }}>{label}</Text>
      </View>
    </PressableScale>
  );
}

/** An icon in a dark square, a title, a line under it, and an arrow. */
export function IconRow({ icon, title, body, onPress, trailing = "chevronRight" }: { icon: IconName; title: string; body?: string | null; onPress: () => void; trailing?: IconName }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={body ? `${title}. ${body}` : title} style={({ pressed }) => ({ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 11, backgroundColor: pressed ? t.fill : "transparent" })}>
      <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: t.avatar, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={19} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontSize: 17, color: t.text }}>{title}</Text>
        {body ? <Text style={{ fontSize: 13, lineHeight: 18, color: t.muted }}>{body}</Text> : null}
      </View>
      <Icon name={trailing} size={trailing === "chevronRight" ? 14 : 18} color={t.subtle} strokeWidth={2.2} />
    </Pressable>
  );
}

/** Rows in a card with hairlines between them. Empty rows (null, false) are skipped. */
export function RowCard({ children, inset = 64 }: { children: ReactNode; inset?: number }) {
  const t = useTheme();
  const rows = Children.toArray(children);
  if (!rows.length) return null;
  return (
    <Card>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={{ height: 0.5, marginLeft: inset, backgroundColor: t.sep }} /> : null}
          {row}
        </Fragment>
      ))}
    </Card>
  );
}

const part = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", ...o }).format(new Date(iso));

/** The small calendar square: JAN over 18. */
export function DateTile({ iso }: { iso: string }) {
  const t = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 52, height: 56, borderRadius: 12, backgroundColor: t.fill, alignItems: "center", justifyContent: "center" }}>
      <Text allowFontScaling={false} style={{ fontSize: 12, fontWeight: "700", color: t.tint, textTransform: "uppercase" }}>{part(iso, { month: "short" }).slice(0, 3)}</Text>
      <Text allowFontScaling={false} style={{ fontSize: 22, lineHeight: 25, fontWeight: "700", color: t.text }}>{part(iso, { day: "numeric" })}</Text>
    </View>
  );
}

export function Tag({ label, tone = "accent" }: { label: string; tone?: "accent" | "quiet" }) {
  const t = useTheme();
  return (
    <View style={{ alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: tone === "accent" ? t.accentSoft : t.fill }}>
      <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 13, fontWeight: "600", color: tone === "accent" ? t.tint : t.muted }}>{label}</Text>
    </View>
  );
}

/** Pick-one buttons in a row that scrolls sideways. */
export function Chips<T extends string>({ options, value, onChange, label }: { options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const t = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel={label} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={({ pressed }) => ({ minHeight: 44, borderRadius: 22, paddingHorizontal: 18, justifyContent: "center", backgroundColor: on ? (t.dark ? "#FFFFFF" : t.btn) : t.card, opacity: pressed ? 0.75 : 1 })}>
            <Text maxFontSizeMultiplier={1.4} style={{ fontSize: 15, fontWeight: "600", color: on ? (t.dark ? INK : t.onBtn) : t.text }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Already on the rota for a day someone says they're away. */
export function ClashNote({ text }: { text: string }) {
  const t = useTheme();
  return (
    <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 10, padding: 12, borderRadius: 14, backgroundColor: t.accentSoft }}>
      <Icon name="alert" size={20} color={t.tint} />
      <Text style={{ flex: 1, fontSize: 15, lineHeight: 20, color: t.text }}>{text}</Text>
    </View>
  );
}

export function ProgressBar({ part: done, color = ORANGE, track }: { part: number; color?: string; track?: string }) {
  const t = useTheme();
  return (
    <View style={{ height: 4, borderRadius: 2, overflow: "hidden", backgroundColor: track ?? t.fill2 }}>
      <View style={{ height: 4, borderRadius: 2, width: `${Math.max(0, Math.min(1, done)) * 100}%`, backgroundColor: color }} />
    </View>
  );
}

/** A picture, or a plain square with an icon while there isn't one. */
export function Thumb({ uri, width, height, radius = 12, icon = "play" }: { uri: string | null | undefined; width: number | "100%"; height?: number; radius?: number; icon?: IconName }) {
  const t = useTheme();
  const box = { width, ...(height ? { height } : { aspectRatio: 16 / 9 }), borderRadius: radius, backgroundColor: t.fill };
  if (uri) return <Image source={{ uri }} accessibilityIgnoresInvertColors resizeMode="cover" style={box} />;
  return (
    <View style={[box, { alignItems: "center", justifyContent: "center" }]}>
      <Icon name={icon} size={22} color={t.subtle} />
    </View>
  );
}

/** A page opened from the Church tab: a big title, the content, and a floating back button. */
export function ChurchPage({ title, lead, refresh, footer, corner, children, ...scroll }: { title?: string; lead?: string; refresh?: () => Promise<unknown>; /** Pinned to the bottom. */ footer?: ReactNode; /** Buttons at the top right, level with Back. */ corner?: ReactNode; children: ReactNode } & Pick<ScrollViewProps, "keyboardShouldPersistTaps">) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const pull = usePullRefresh(refresh ?? (async () => undefined));
  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView {...scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: footer ? 24 : insets.bottom + 40, gap: 18 }} refreshControl={refresh ? <RefreshControl {...pull} tintColor={ORANGE} /> : undefined}>
        {title ? (
          <View style={{ gap: 6, paddingHorizontal: 4 }}>
            <LargeTitle>{title}</LargeTitle>
            {lead ? <Text style={{ fontSize: 16, lineHeight: 22, color: t.muted }}>{lead}</Text> : null}
          </View>
        ) : null}
        {children}
      </ScrollView>
      {footer ? <View style={{ paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 10, borderTopWidth: 0.5, borderTopColor: t.sep, backgroundColor: t.grouped }}>{footer}</View> : null}
      <FloatingBack background={t.grouped} />
      {corner ? <View style={{ position: "absolute", top: insets.top + 6 - HEADER_LIFT, right: 16, flexDirection: "row", gap: 8 }}>{corner}</View> : null}
    </View>
  );
}
