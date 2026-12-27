// The formatting bar over the keyboard in a note, after Apple Notes: one glass
// pill that scrolls sideways. "Aa" lifts the paragraph styles out of it (on iOS
// 26 the two are one piece of glass until they part), and Link turns the same
// pill into a field to type the address in.

import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { Animated, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextStyle } from "react-native";
import type { EnrichedTextInputInstance, OnChangeStateEvent, OnLinkDetected } from "react-native-enriched-html";
import { GlassContainer } from "expo-glass-effect";
import { GlassSurface, liquidGlass } from "@/components/GlassSurface";
import { Icon, type IconName } from "@/components/Icon";
import { reduceMotion, springs } from "@/components/Motion";
import { haptic } from "@/lib/haptics";
import { useTheme } from "@/theme/tokens";

export const TOOLBAR_HEIGHT = 48;
const GAP = 8;

/** Orange, see-through enough to read ink or white words on it, so it suits light and dark. */
const HIGHLIGHT = "rgba(245,128,33,0.36)";

const ALIGN = { left: { icon: "alignLeft", next: "center" }, center: { icon: "alignCenter", next: "right" }, right: { icon: "alignRight", next: "left" } } as const;

export interface NoteToolbarProps {
  editor: RefObject<EnrichedTextInputInstance | null>;
  /** What's on where the caret is. Null until the editor says. */
  state: OnChangeStateEvent | null;
  selection: { start: number; end: number; text: string };
  /** The link the caret is in, if any. */
  link: OnLinkDetected | null;
  onPhoto: () => void;
  onVerse: () => void;
  /** Marks the line with where the sermon has got to. Null when none is open. */
  onMoment: (() => void) | null;
  onMove: (by: -1 | 1) => void;
  /** Typing an address: the editor isn't focused, but the bar has to stay. */
  onLinking: (on: boolean) => void;
}

export function NoteToolbar({ editor, state, selection, link, onPhoto, onVerse, onMoment, onMove, onLinking }: NoteToolbarProps) {
  const t = useTheme();
  const [styles, setStyles] = useState(false);
  const [linking, setLinking] = useState<{ start: number; end: number; text: string; url: string; existing: boolean } | null>(null);
  // Glass on a white page has no edge of its own.
  const pill = { height: TOOLBAR_HEIGHT, borderRadius: TOOLBAR_HEIGHT / 2, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: t.sep } as const;
  const run = (command: (e: EnrichedTextInputInstance) => void) => () => {
    haptic.selection();
    if (editor.current) command(editor.current);
  };

  const heading = state?.h1.isActive ? "h1" : state?.h2.isActive ? "h2" : state?.h3.isActive ? "h3" : null;
  const align = ALIGN[(state?.alignment ?? "left") as keyof typeof ALIGN] ?? ALIGN.left;
  const highlighted = Boolean(state?.customStyle.backgroundColor);

  function startLink() {
    const here = state?.link.isActive ? link : null;
    setLinking(here ? { ...here, existing: true } : { start: selection.start, end: selection.end, text: selection.text, url: "", existing: false });
    onLinking(true);
  }
  function endLink() {
    setLinking(null);
    editor.current?.focus();
    onLinking(false);
  }
  function saveLink() {
    const url = linking?.url.trim();
    if (linking && url) {
      const full = /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`;
      editor.current?.setLink(linking.start, linking.end, linking.text || url, full);
    }
    endLink();
  }

  const button = (key: string, label: string, on: boolean, onPress: () => void, child: ReactNode, disabled = false) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on, disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ width: 50, height: TOOLBAR_HEIGHT, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.35 : pressed ? 0.5 : 1 })}>
      {/* A new view each way: Android draws one that gains a colour later without its round corners. */}
      <View key={on ? "on" : "off"} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: on ? t.accent : "transparent" }}>{child}</View>
    </Pressable>
  );
  const ink = (on: boolean) => (on ? t.onAccent : t.text);
  const icon = (name: IconName, label: string, on: boolean, onPress: () => void) => button(name, label, on, onPress, <Icon name={name} size={23} color={ink(on)} strokeWidth={1.9} />);
  const letter = (text: string, label: string, on: boolean, onPress: () => void, style: TextStyle, disabled = false) =>
    button(
      label,
      label,
      on,
      onPress,
      <Text maxFontSizeMultiplier={1.2} style={[{ fontSize: 21, color: ink(on) }, style]}>
        {text}
      </Text>,
      disabled,
    );

  if (linking) {
    const action = (label: string, onPress: () => void, color = t.text) => (
      <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6} style={{ height: TOOLBAR_HEIGHT, justifyContent: "center", paddingHorizontal: 8 }}>
        <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 16, fontWeight: "600", color }}>{label}</Text>
      </Pressable>
    );
    return (
      <Glasses>
      <GlassSurface key="bar" style={[pill, { flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 8 }]}>
        <TextInput
          autoFocus
          value={linking.url}
          onChangeText={(url) => setLinking({ ...linking, url })}
          onSubmitEditing={saveLink}
          submitBehavior="submit"
          placeholder="Type or paste a link"
          placeholderTextColor={t.subtle}
          selectionColor={t.accent}
          accessibilityLabel="Link"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="done"
          maxFontSizeMultiplier={1.3}
          style={{ flex: 1, height: TOOLBAR_HEIGHT, fontSize: 17, color: t.text }}
        />
        {linking.existing ? action("Open", () => void Linking.openURL(linking.url).catch(() => undefined)) : null}
        {linking.existing
          ? action("Remove", () => {
              editor.current?.removeLink(linking.start, linking.end);
              endLink();
            })
          : action("Cancel", endLink)}
        {action("Done", saveLink, t.tint)}
      </GlassSurface>
      </Glasses>
    );
  }

  const style = (label: string, on: boolean, onPress: () => void, look: TextStyle) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on }}
      onPress={() => {
        setStyles(false);
        if (!on) onPress();
      }}
      style={{ paddingHorizontal: 14, height: 36, borderRadius: 18, justifyContent: "center", backgroundColor: on ? t.accent : "transparent" }}
    >
      <Text maxFontSizeMultiplier={1.1} style={[{ color: ink(on) }, look]}>{label}</Text>
    </Pressable>
  );
  /** Headings are switches: Body is whichever one is on, switched off. */
  const body = run((e) => (heading === "h1" ? e.toggleH1() : heading === "h2" ? e.toggleH2() : heading === "h3" ? e.toggleH3() : undefined));

  return (
    <Glasses>
      {styles ? (
        <Lift key="styles">
        <GlassSurface style={pill}>
          <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "space-between", paddingHorizontal: 6 }}>
            {style("Title", heading === "h1", run((e) => e.toggleH1()), { fontSize: 21, fontWeight: "700" })}
            {style("Heading", heading === "h2", run((e) => e.toggleH2()), { fontSize: 18, fontWeight: "700" })}
            {style("Subheading", heading === "h3", run((e) => e.toggleH3()), { fontSize: 16, fontWeight: "600" })}
            {style("Body", heading === null, body, { fontSize: 16 })}
          </ScrollView>
        </GlassSurface>
        </Lift>
      ) : null}
      <GlassSurface key="bar" style={pill}>
        <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 4 }}>
          {letter("Aa", "Text style", styles, () => setStyles(!styles), { fontSize: 20 })}
          {onMoment ? icon("clock", "Mark this moment in the sermon", false, onMoment) : null}
          {icon("checklist", "Checklist", Boolean(state?.checkboxList.isActive), run((e) => e.toggleCheckboxList(false)))}
          {icon("book", "Add verse", false, onVerse)}
          {icon("paperclip", "Add photo", false, onPhoto)}
          {/* A heading is bold already. */}
          {letter("B", "Bold", Boolean(state?.bold.isActive), run((e) => e.toggleBold()), { fontWeight: "800" }, Boolean(state?.bold.isBlocking))}
          {letter("I", "Italic", Boolean(state?.italic.isActive), run((e) => e.toggleItalic()), { fontStyle: "italic", fontFamily: "Georgia" })}
          {letter("U", "Underline", Boolean(state?.underline.isActive), run((e) => e.toggleUnderline()), { textDecorationLine: "underline" })}
          {letter("S", "Strikethrough", Boolean(state?.strikeThrough.isActive), run((e) => e.toggleStrikeThrough()), { textDecorationLine: "line-through" })}
          {icon("highlighter", "Highlight", highlighted, run((e) => e.setStyle({ backgroundColor: highlighted ? null : HIGHLIGHT })))}
          {icon("link", "Link", Boolean(state?.link.isActive), startLink)}
          {icon("bullets", "Bulleted list", Boolean(state?.unorderedList.isActive), run((e) => e.toggleUnorderedList()))}
          {icon("numbers", "Numbered list", Boolean(state?.orderedList.isActive), run((e) => e.toggleOrderedList()))}
          {icon("quote", "Quote", Boolean(state?.blockQuote.isActive), run((e) => e.toggleBlockQuote()))}
          {icon(align.icon, `Alignment, ${align.icon.replace("align", "").toLowerCase()}`, false, run((e) => e.setTextAlignment(align.next)))}
          {icon("lineUp", "Move line up", false, () => onMove(-1))}
          {icon("lineDown", "Move line down", false, () => onMove(1))}
        </ScrollView>
      </GlassSurface>
    </Glasses>
  );
}

/** Glass that joins up when pieces come closer than the gap they rest at. */
function Glasses({ children }: { children: ReactNode }) {
  const style = { gap: GAP };
  return liquidGlass ? <GlassContainer spacing={GAP - 1} style={style}>{children}</GlassContainer> : <View style={style}>{children}</View>;
}

/** Rises from behind the bar below it. Never faded: glass stops drawing at no opacity. */
function Lift({ children }: { children: ReactNode }) {
  const [y] = useState(() => new Animated.Value(reduceMotion() ? 0 : TOOLBAR_HEIGHT + GAP));
  useEffect(() => {
    Animated.spring(y, { toValue: 0, ...springs.enter, useNativeDriver: true }).start();
  }, [y]);
  return <Animated.View style={{ transform: [{ translateY: y }] }}>{children}</Animated.View>;
}
