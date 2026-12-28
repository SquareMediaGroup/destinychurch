// Destiny One UI primitives, matching the Claude Design prototype.
//
// The signature element is the "beam": a rotating orange arc around primary
// buttons and focused fields. The prototype draws it with a CSS conic-gradient;
// React Native has none, so here a large linear gradient spins behind a
// rounded, clipped frame, which reads the same at 1.5px.

import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { D1_ROLE_LABELS, D1_STATUS_URL, OUTAGE_MESSAGE, type D1LeaderRole } from "@destiny/shared";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  type SwitchProps,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePane } from "@/components/Pane";
import { usePageSheetPadding } from "@/components/Sheet";
import { GlassSurface } from "@/components/GlassSurface";
import { HeaderButtons } from "@/components/HeaderButtons";
import { Icon, type IconName } from "@/components/Icon";
import { Appear, Pop, PressableScale, Shake } from "@/components/Motion";
import { haptic } from "@/lib/haptics";
import { useReduceMotion } from "@/lib/systemSettings";
import { useKeepUnsaved } from "@/lib/unsaved";
import { useKeyboardOverlap } from "@/lib/useKeyboardOverlap";
import { useKeyboardShown } from "@/lib/useKeyboardShown";
import type { HeaderGroups } from "@/state/topButtons";
import { ORANGE, ORANGE_LIGHT, useTheme } from "@/theme/tokens";

// ── Beam ────────────────────────────────────────────────────────────────────

function useSpin(active: boolean, durationMs = 3200) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: durationMs, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [active, durationMs, v]);
  return v.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
}

/** A rounded frame with the rotating orange beam as its 1.5px border. */
export function Beam({
  children,
  radius,
  active = true,
  dim = "rgba(245,128,33,0.22)",
  hidden,
  style,
}: {
  children: ReactNode;
  radius: number;
  active?: boolean;
  dim?: string;
  /** Only a picture of something VoiceOver reads elsewhere. */
  hidden?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [side, setSide] = useState(0);
  // With Reduce Motion the border still lights up; it just stays still.
  const still = useReduceMotion();
  const rotate = useSpin(active && !still);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSide(Math.ceil(Math.hypot(width, height)));
  };
  return (
    <View
      onLayout={onLayout}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
      style={[
        { borderRadius: radius, padding: 1.5, overflow: "hidden" },
        active && { shadowColor: ORANGE, shadowOpacity: 0.45, shadowRadius: 9, shadowOffset: { width: 0, height: 0 } },
        style,
      ]}
    >
      {active && side > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={{ position: "absolute", width: side, height: side, left: "50%", top: "50%", marginLeft: -side / 2, marginTop: -side / 2, transform: [{ rotate }] }}
        >
          <LinearGradient
            colors={[dim, dim, ORANGE, ORANGE_LIGHT, dim]}
            locations={[0, 0.55, 0.78, 0.88, 1]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
      {children}
    </View>
  );
}

// ── Buttons ─────────────────────────────────────────────────────────────────

/** White on this is 5.5:1. */
const DELETE_RED = "#C9281E";

export function PrimaryButton({ label, onPress, busy, disabled, destructive, style }: { label: string; onPress: () => void; busy?: boolean; disabled?: boolean; /** Deletes something: red, and without the glow that invites a tap. */ destructive?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const off = disabled || busy;
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress} feedback="tick" scaleTo={0.97} wrapStyle={style}>
      {({ pressed }) => (
        <Beam radius={999} active={!disabled && !destructive} dim={destructive ? "transparent" : undefined} style={{ opacity: disabled ? 0.4 : 1 }}>
          <View style={[styles.pill, { backgroundColor: destructive ? DELETE_RED : t.btn, opacity: pressed ? 0.88 : 1 }]}>
            {busy ? <ActivityIndicator color={destructive ? "#FFFFFF" : t.onBtn} /> : <Text style={[styles.pillText, { color: destructive ? "#FFFFFF" : t.onBtn }]}>{label}</Text>}
          </View>
        </Beam>
      )}
    </PressableScale>
  );
}

export function SecondaryButton({ label, onPress, busy, style }: { label: string; onPress: () => void; busy?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      scaleTo={0.97}
      style={({ pressed }) => [styles.pill, { backgroundColor: t.fill, opacity: pressed ? 0.75 : 1 }, style]}
    >
      {busy ? <ActivityIndicator color={t.text} /> : <Text style={[styles.pillText, { color: t.text }]}>{label}</Text>}
    </PressableScale>
  );
}

export function TextButton({ label, onPress, color, style }: { label: string; onPress: () => void; color?: string; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={12} style={({ pressed }) => [{ opacity: pressed ? 0.5 : 1 }, style]}>
      <Text style={{ fontSize: 17, color: color ?? t.tint }}>{label}</Text>
    </Pressable>
  );
}

/** Round glass button used for back / close / search in the floating headers. */
export function GlassIconButton({ icon, label, onPress, size = 44 }: { icon: IconName; label: string; onPress: () => void; size?: number }) {
  const t = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} scaleTo={0.9}>
      {({ pressed }) => (
        <GlassSurface interactive style={[{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.75 : 1 }, t.shadow]}>
          <Icon name={icon} size={icon === "close" ? 16 : 22} color={t.text} strokeWidth={icon === "close" ? 2.6 : 2.2} />
        </GlassSurface>
      )}
    </PressableScale>
  );
}

export function BackButton({ icon = "back", onPress }: { icon?: "back" | "close"; onPress?: () => void }) {
  // In one half of the split view there's nothing to go back to.
  const pane = usePane();
  if (pane && !onPress) return <View style={{ width: 44, height: 44 }} />;
  return <GlassIconButton icon={icon} label={icon === "close" ? "Close" : "Back"} onPress={onPress ?? (() => (router.canGoBack() ? router.back() : router.replace("/")))} />;
}

// ── Fields ──────────────────────────────────────────────────────────────────

/** A text field whose border lights up with the beam while focused. */
export function Field({
  radius = 16,
  background,
  leading,
  footer,
  inputStyle,
  containerStyle,
  ref,
  ...input
}: TextInputProps & { ref?: Ref<TextInputInstance>; radius?: number; background?: string; leading?: ReactNode; footer?: ReactNode; inputStyle?: StyleProp<TextStyle>; containerStyle?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <Beam radius={radius} active={focused} dim="rgba(245,128,33,0.25)" style={[!focused && { padding: 1.5 }, containerStyle]}>
      <View style={{ borderRadius: radius - 1.5, backgroundColor: background ?? t.field, paddingHorizontal: 16, flexDirection: input.multiline ? "column" : "row", alignItems: input.multiline ? "stretch" : "center", gap: 10 }}>
        {leading}
        <TextInput
          ref={ref}
          placeholderTextColor={t.subtle}
          selectionColor={ORANGE}
          // A placeholder is only a value to VoiceOver, and goes once you type. Pass a label where it isn't the field's name.
          accessibilityLabel={input.placeholder}
          {...input}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[{ flex: input.multiline ? undefined : 1, minHeight: 52, fontSize: 17, color: t.text }, input.multiline && { minHeight: 80, paddingTop: 14, textAlignVertical: "top" }, inputStyle]}
        />
        {footer}
      </View>
    </Beam>
  );
}

export function FieldLabel({ children, optional }: { children: string; optional?: boolean }) {
  const t = useTheme();
  return (
    <Text style={{ paddingHorizontal: 4, fontSize: 13, fontWeight: "600", color: t.muted }}>
      {children}
      {optional ? <Text style={{ fontWeight: "400", color: t.subtle }}> Optional</Text> : null}
    </Text>
  );
}

// ── Avatars and badges ──────────────────────────────────────────────────────

export function initials(name: string | null | undefined): string {
  return (name ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function Avatar({ name, size, radius, announcements, assistant, uri }: { name: string; size: number; radius?: number; announcements?: boolean; assistant?: boolean; uri?: string | null }) {
  const t = useTheme();
  const r = radius ?? size / 2;
  if (assistant) {
    return (
      <View style={{ width: size, height: size, borderRadius: r, backgroundColor: t.accentSoft, alignItems: "center", justifyContent: "center" }}>
        <Icon name="sparkle" size={Math.round(size * 0.5)} color={t.tint} strokeWidth={1.9} />
      </View>
    );
  }
  if (announcements) {
    return (
      <View style={{ width: size, height: size, borderRadius: r, backgroundColor: t.accentSoft, alignItems: "center", justifyContent: "center" }}>
        <Icon name="megaphone" size={Math.round(size * 0.46)} color={t.tint} strokeWidth={1.9} />
      </View>
    );
  }
  if (uri) {
    return (
      <Image
        source={{ uri }}
        accessibilityIgnoresInvertColors
        style={{ width: size, height: size, borderRadius: r, backgroundColor: t.avatar }}
      />
    );
  }
  return (
    <View style={{ width: size, height: size, borderRadius: r, backgroundColor: t.avatar, alignItems: "center", justifyContent: "center" }}>
      {/* The circle doesn't grow with the text size, so its initials don't either. */}
      <Text allowFontScaling={false} style={{ color: "#FFFFFF", fontSize: Math.round(size * 0.37), fontWeight: "600", letterSpacing: 0.5 }}>{initials(name)}</Text>
    </View>
  );
}

/** The small "Beta" label on DestinyAI (and anything else still in beta). */
export function BetaTag() {
  const t = useTheme();
  return (
    <View accessibilityLabel="Beta" style={{ backgroundColor: t.accentSoft, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5 }}>
      <Text style={{ fontSize: 11, fontWeight: "700", letterSpacing: 0.3, color: t.tint }}>BETA</Text>
    </View>
  );
}

export function CountBadge({ count, small }: { count: number; small?: boolean }) {
  const t = useTheme();
  const h = small ? 20 : 22;
  return (
    <Appear from={{ scale: 0.4 }}>
      <Pop value={count} style={{ minWidth: h, height: h, borderRadius: h / 2, backgroundColor: ORANGE, alignItems: "center", justifyContent: "center", paddingHorizontal: small ? 6 : 7 }}>
        <Text maxFontSizeMultiplier={1.2} style={{ color: t.onAccent, fontSize: small ? 12 : 13, fontWeight: "600", fontVariant: ["tabular-nums"] }}>{count > 99 ? "99+" : count}</Text>
      </Pop>
    </Appear>
  );
}

export function RoleTag({ label }: { label: string }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.accentSoft, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5 }}>
      <Text style={{ fontSize: 11, fontWeight: "700", letterSpacing: 0.3, color: t.tint }}>{label}</Text>
    </View>
  );
}

/**
 * The tag beside someone's name: their account role (Admin, Senior Leader, CG
 * Leader) if they have one, otherwise "Group admin" when they run this group.
 */
export function MemberTag({ tag, groupAdmin }: { tag: D1LeaderRole | null; groupAdmin: boolean }) {
  if (tag) return <RoleTag label={D1_ROLE_LABELS[tag]} />;
  return groupAdmin ? <RoleTag label="Group admin" /> : null;
}

// ── Cards and lists ─────────────────────────────────────────────────────────

export function Card({ children, style, shadow }: { children: ReactNode; style?: StyleProp<ViewStyle>; shadow?: boolean }) {
  const t = useTheme();
  return <View style={[{ borderRadius: 22, backgroundColor: t.card, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: t.glassLine }, shadow && t.shadow, style]}>{children}</View>;
}

export function Separator({ inset = 16 }: { inset?: number }) {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.sep, marginLeft: inset }} />;
}

export function SectionLabel({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text accessibilityRole="header" style={{ paddingHorizontal: 16, fontSize: 13, fontWeight: "600", color: t.muted }}>{children}</Text>;
}

/** `value` sits at the end of the row; `body` is a smaller line under the label, for anything longer. */
export function SettingsRow({ icon, iconBg, iconColor, label, body, value, onPress, chevron = true }: { icon?: IconName; iconBg?: string; iconColor?: string; label: string; body?: string; value?: string; onPress?: () => void; chevron?: boolean }) {
  const t = useTheme();
  // At the accessibility text sizes there isn't room side by side: the value goes under its label.
  const stacked = useWindowDimensions().fontScale > 1.4;
  return (
    <Pressable
      accessible
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={body ? `${label}. ${body}` : label}
      accessibilityValue={value ? { text: value } : undefined}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: pressed ? t.fill : "transparent" }]}
    >
      {icon ? (
        <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: iconBg ?? t.avatar, alignItems: "center", justifyContent: "center" }}>
          <Icon name={icon} size={18} color={iconColor ?? "#FFFFFF"} />
        </View>
      ) : null}
      <View style={{ flex: 1, flexDirection: stacked ? "column" : "row", alignItems: stacked ? "flex-start" : "center", gap: stacked ? 2 : 14 }}>
        <View style={{ flex: stacked ? undefined : 1, gap: 1 }}>
          <Text style={{ fontSize: 17, color: t.text }}>{label}</Text>
          {body ? <Text style={{ fontSize: 13, lineHeight: 18, color: t.muted }}>{body}</Text> : null}
        </View>
        {value ? <Text style={{ flexShrink: 1, fontSize: 17, color: t.muted }}>{value}</Text> : null}
      </View>
      {chevron && onPress ? <Icon name="chevronRight" size={14} color={t.subtle} strokeWidth={2.4} /> : null}
    </Pressable>
  );
}

/** Full-width card button, e.g. "Sign out", "Leave group". */
export function CardButton({ label, onPress, busy }: { label: string; onPress: () => void; busy?: boolean }) {
  const t = useTheme();
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} disabled={busy} scaleTo={0.98} style={({ pressed }) => [{ minHeight: 50, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 22, backgroundColor: pressed ? t.fill : t.card, borderWidth: StyleSheet.hairlineWidth, borderColor: t.glassLine, alignItems: "center", justifyContent: "center" }]}>
      {busy ? <ActivityIndicator color={t.tint} /> : <Text style={{ fontSize: 17, color: t.tint, textAlign: "center" }}>{label}</Text>}
    </PressableScale>
  );
}

// ── Screen scaffolding ──────────────────────────────────────────────────────

export function LargeTitle({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  // Capped like the system's own large titles: at the biggest text sizes an uncapped 34pt title breaks mid-word on a small phone.
  return <Text accessibilityRole="header" maxFontSizeMultiplier={1.5} style={[{ fontSize: 34, fontWeight: "700", letterSpacing: 0.3, color: t.text }, style]}>{children}</Text>;
}

export function Lead({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return <Text style={[{ fontSize: 17, lineHeight: 23, color: t.muted }, style]}>{children}</Text>;
}

/** The floating header used by modal-style screens: close/back, centred title. */
export function ModalHeader({ title, icon = "close", onClose }: { title: string; icon?: "back" | "close"; /** Instead of going back. */ onClose?: () => void }) {
  const t = useTheme();
  return (
    <View style={{ minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <BackButton icon={icon} onPress={onClose} />
      <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ flexShrink: 1, marginHorizontal: 8, textAlign: "center", fontSize: 17, fontWeight: "600", color: t.text }}>
        {title}
      </Text>
      <View style={{ width: 44 }} />
    </View>
  );
}

/**
 * The frame for a modal form: header, scrolling fields, and a button pinned at
 * the bottom that rises above the keyboard.
 */
export function ModalForm({ children, unsaved = false }: { children: ReactNode; /** Closing now would lose something: ask first (call doneWithForm() before leaving once it's sent). */ unsaved?: boolean }) {
  useKeepUnsaved(unsaved);
  const t = useTheme();
  const padding = usePageSheetPadding();
  const keyboard = useKeyboardShown();
  const overlap = useKeyboardOverlap();
  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== "ios"} style={{ flex: 1, backgroundColor: t.grouped }}>
      <View style={{ flex: 1, ...padding, ...(keyboard ? { paddingBottom: overlap + 16 } : null) }}>{children}</View>
    </KeyboardAvoidingView>
  );
}

/** Back (and the page's own buttons, if any) over a fading top edge, for grouped scroll screens. */
export function FloatingBack({ background, right }: { background: string; right?: HeaderGroups }) {
  const insets = useSafeAreaInsets();
  return (
    <>
      <LinearGradient pointerEvents="none" colors={[background, background, withAlpha(background, 0)]} locations={[0, 0.5, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top + 66 }} />
      <HeaderButtons right={right} />
    </>
  );
}

export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export function Centered({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 8 }}>{children}</View>;
}

export function EmptyState({ title, body }: { title: string; body?: string }) {
  const t = useTheme();
  return (
    <Appear from={{ y: 16, scale: 0.97 }} style={{ paddingVertical: 80, paddingHorizontal: 40, alignItems: "center", gap: 6 }}>
      <Text style={{ fontSize: 20, fontWeight: "600", color: t.text, textAlign: "center" }}>{title}</Text>
      {body ? <Text style={{ fontSize: 15, lineHeight: 20, color: t.muted, textAlign: "center" }}>{body}</Text> : null}
    </Appear>
  );
}

// ── Loading skeletons ───────────────────────────────────────────────────────

/** Shared pulse so every placeholder on screen breathes in step. */
function usePulse() {
  const [v] = useState(() => new Animated.Value(0.55));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.55, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return v;
}

/** Wraps a block of placeholders in one pulsing, screen-reader-labelled view. */
export function SkeletonGroup({ label, children, style }: { label: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const opacity = usePulse();
  return (
    <Animated.View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }} style={[{ opacity }, style]}>
      {children}
    </Animated.View>
  );
}

/** One grey placeholder shape. Put it inside a SkeletonGroup to animate. */
export function Bone({ width, height, radius, style }: { width?: ViewStyle["width"]; height: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ width: width ?? "100%", height, borderRadius: radius ?? height / 2, backgroundColor: t.fill }, style]} />;
}

/** Placeholder for a card of avatar + two-line rows (members, groups). */
export function SkeletonRows({ count, avatar = 40 }: { count: number; avatar?: number }) {
  const t = useTheme();
  return (
    <Card>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 16 }}>
          <Bone width={avatar} height={avatar} />
          <View style={{ flex: 1, gap: 7, paddingVertical: 14, paddingRight: 16, borderBottomWidth: i < count - 1 ? StyleSheet.hairlineWidth : 0, borderBottomColor: t.sep }}>
            <Bone width={`${45 + ((i * 17) % 30)}%`} height={14} />
            <Bone width={`${25 + ((i * 11) % 20)}%`} height={11} />
          </View>
        </View>
      ))}
    </Card>
  );
}

/** E3: generic error with Try again, showing the server's message. */
/** During an outage (OUTAGE_MESSAGE) it also offers the status page. */
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useTheme();
  return (
    <Appear from={{ y: 16 }} style={{ paddingVertical: 60, paddingHorizontal: 32, alignItems: "center", gap: 14 }}>
      <Text style={{ fontSize: 15, lineHeight: 20, color: t.muted, textAlign: "center" }}>{message}</Text>
      <SecondaryButton label="Try again" onPress={onRetry} style={{ paddingHorizontal: 28 }} />
      {message === OUTAGE_MESSAGE ? <TextButton label="Check status" onPress={() => void Linking.openURL(D1_STATUS_URL)} /> : null}
    </Appear>
  );
}

/**
 * Inline error line under a form. A new error shakes in with an error haptic;
 * `live` (validation that updates as you type) just shows, without either.
 */
export function FormError({ message, live }: { message: string | null; live?: boolean }) {
  const t = useTheme();
  useEffect(() => {
    if (!message || live) return;
    haptic.error();
    // Queued, so VoiceOver finishes the field it's on first.
    AccessibilityInfo.announceForAccessibilityWithOptions(message, { queue: true });
  }, [message, live]);
  if (!message) return null;
  return (
    <Shake trigger={live ? null : message} style={{ flexDirection: "row", gap: 8, alignItems: "flex-start", paddingHorizontal: 4 }}>
      <Icon name="alertCircle" size={15} color={t.tint} strokeWidth={2.2} />
      <Text style={{ flex: 1, fontSize: 13, lineHeight: 18, color: t.tint }}>{message}</Text>
    </Shake>
  );
}

// ── Dialogs ─────────────────────────────────────────────────────────────────

/**
 * Asks before doing something, with the system's own alert: it scrolls at the
 * largest text sizes, reads properly in VoiceOver, and shows a `destructive`
 * action in red instead of making it the button that stands out.
 */
export function ConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  destructive,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  /** It deletes something or can't easily be undone. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const latest = useRef({ title, body, confirmLabel, destructive, onConfirm, onCancel });
  useEffect(() => {
    latest.current = { title, body, confirmLabel, destructive, onConfirm, onCancel };
  });
  useEffect(() => {
    if (!visible) return;
    const q = latest.current;
    haptic.warning();
    Alert.alert(
      q.title,
      q.body,
      [
        { text: "Cancel", style: "cancel", onPress: () => latest.current.onCancel() },
        { text: q.confirmLabel, style: q.destructive ? "destructive" : "default", onPress: () => latest.current.onConfirm() },
      ],
      { cancelable: true, onDismiss: () => latest.current.onCancel() },
    );
  }, [visible]);
  return null;
}

/** The system switch in our colours. Left alone, Android's has a teal thumb. */
export function Toggle({ disabled, ...props }: Pick<SwitchProps, "value" | "onValueChange" | "disabled" | "accessibilityLabel">) {
  const t = useTheme();
  const android = Platform.OS === "android" ? { thumbColor: "#FFFFFF", style: { opacity: disabled ? 0.5 : 1 } } : null;
  return <Switch {...props} {...android} disabled={disabled} trackColor={{ true: ORANGE, false: t.fill2 }} />;
}

/** An on/off setting. */
export function SwitchRow({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 16 }}>
      <Text style={{ flex: 1, fontSize: 17, color: t.text }}>{label}</Text>
      <Toggle value={on} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

/** A check mark on the right of a picker row. */
export function PickRow({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      onPress={() => {
        if (!on) haptic.selection();
        onPress();
      }}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", paddingLeft: 16, backgroundColor: pressed ? t.fill : "transparent" }]}>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", paddingVertical: 13, paddingRight: 16 }}>
        <Text style={{ flex: 1, fontSize: 17, color: t.text }}>{label}</Text>
        {on ? (
          <Appear from={{ scale: 0.3 }}>
            <Icon name="check" size={18} color={t.tint} strokeWidth={2.8} />
          </Appear>
        ) : null}
      </View>
    </Pressable>
  );
}

export const styles = StyleSheet.create({
  pill: { minHeight: 52, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  pillText: { fontSize: 17, fontWeight: "600", letterSpacing: -0.2 },
});
