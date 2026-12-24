// One sermon note, laid out like Apple Notes: a page you type straight on to,
// whose first line is the title, with the formatting bar over the keyboard
// while you write and a tick to finish. Every Bible reference in it shows as a
// verse card underneath. Share sends the words to a chat as a message from you.
//
// The editor is the phone's own text view (react-native-enriched-html). It
// holds the note while you type and reports each change as HTML; we save that a
// moment after typing stops, and on leaving.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Paths } from "expo-file-system";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { EnrichedTextInput, type EnrichedTextInputInstance, type OnChangeStateEvent, type OnLinkDetected } from "react-native-enriched-html";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { findReferences } from "@destiny/shared";
import { GlassSurface } from "@/components/GlassSurface";
import { Icon } from "@/components/Icon";
import { PressableScale } from "@/components/Motion";
import { NoteToolbar, TOOLBAR_HEIGHT } from "@/components/NoteToolbar";
import { HEADER_LIFT } from "@/components/ScreenInsets";
import { VerseCard } from "@/components/VerseCard";
import { BackButton, SectionLabel, withAlpha } from "@/components/ui";
import { activeMemberId } from "@/lib/accounts";
import { choose } from "@/lib/choose";
import { addPhoto, editorText, isBlankNote, lineAt, lineEnd, lineStart, moveLines, photosForSaving, photosForShowing, plainNote, readLines, sameNote } from "@/lib/noteHtml";
import { addNotePhoto } from "@/lib/notePhotos";
import { useKeyboardOverlap } from "@/lib/useKeyboardOverlap";
import { useSettled } from "@/lib/useSettled";
import { deleteNote, getNote, noteHtml, saveNote, tidyNotePhotos, useNotes, type SermonNote } from "@/state/notes";
import { useTheme } from "@/theme/tokens";

const MAX_CARDS = 10;
const SAVE_AFTER_MS = 600;
/** The tallest a photo is drawn, so one never fills the page. */
const PHOTO_MAX_HEIGHT = 420;
const PHOTO_SETTLES_MS = 200;

/** What typing a line's start turns it into. "# " and "- " worked in notes before the bar did. */
const SHORTCUTS = [
  { trigger: "# ", style: "h2" as const },
  { trigger: "- ", style: "unordered_list" as const },
  { trigger: "* ", style: "unordered_list" as const },
  { trigger: "1. ", style: "ordered_list" as const },
  { trigger: "[] ", style: "checkbox_list" as const },
];

export default function Note() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const loaded = useNotes() !== undefined;
  const note = getNote(id);
  // Kept once it's open: a blank note is deleted on the way out, while it's still sliding away.
  const [opened, setOpened] = useState<SermonNote | null>(null);
  if (note && opened?.id !== note.id) setOpened(note);

  if (opened?.id === id) return <Editor key={id} note={opened} />;
  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 80, paddingHorizontal: 20 }}>
      {loaded ? <Text style={{ fontSize: 16, color: t.muted }}>This note isn&apos;t on this phone any more.</Text> : null}
      <View style={{ position: "absolute", top: insets.top + 6 - HEADER_LIFT, left: 16 }}>
        <BackButton />
      </View>
    </View>
  );
}

function Editor({ note }: { note: SermonNote }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const overlap = useKeyboardOverlap();
  const { id } = note;
  const editor = useRef<EnrichedTextInputInstance>(null);
  const [first] = useState(() => noteHtml(note));
  const [startsBlank] = useState(() => isBlankNote(first));

  /** The note as it is in the editor, for commands that need it at once. */
  const live = useRef(first);
  const removed = useRef(false);
  const [html, setHtml] = useState(first);
  const [state, setState] = useState<OnChangeStateEvent | null>(null);
  const [selection, setSelection] = useState({ start: 0, end: 0, text: "" });
  const [link, setLink] = useState<OnLinkDetected | null>(null);
  const [focused, setFocused] = useState(false);
  const [linking, setLinking] = useState(false);
  const editing = focused || linking;

  // ── Saving ────────────────────────────────────────────────────────────────
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const save = useCallback((): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const saved = getNote(id);
    // Opening a note makes the editor report it, which isn't a change to it.
    if (removed.current || !saved || sameNote(live.current, noteHtml(saved))) return Promise.resolve();
    return saveNote(id, live.current);
  }, [id]);

  function changed(value: string) {
    live.current = photosForSaving(value);
    setHtml(live.current);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), SAVE_AFTER_MS);
  }

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s !== "active" && void save());
    return () => {
      sub.remove();
      // As in Apple Notes, a note with nothing in it isn't kept.
      if (!removed.current && isBlankNote(live.current)) void deleteNote(id);
      else void save().then(tidyNotePhotos);
    };
  }, [id, save]);

  /** Puts a changed note in the editor, with the caret at `caret` in its text. */
  const show = useCallback((next: string, caret: number) => {
    live.current = next;
    editor.current?.setValue(photosForShowing(next, Paths.document.uri));
    editor.current?.setSelection(caret, caret);
  }, []);

  // Back from Add verse, which adds to the saved note.
  useFocusEffect(
    useCallback(() => {
      const saved = getNote(id);
      if (!saved || sameNote(noteHtml(saved), live.current)) return;
      const next = noteHtml(saved);
      const before = readLines(live.current);
      const added = readLines(next).findIndex((l, i) => l.inner !== before[i]?.inner);
      show(next, lineEnd(editorText(next), added < 0 ? before.length : added));
    }, [id, show]),
  );

  // ── Commands ──────────────────────────────────────────────────────────────
  function addVerse() {
    const after = lineAt(editorText(live.current), selection.end);
    void save().then(() => router.push({ pathname: "/verse", params: { note: id, after: String(after) } }));
  }

  function move(by: -1 | 1) {
    const text = editorText(live.current);
    const from = lineAt(text, selection.start);
    const to = lineAt(text, selection.end);
    const next = moveLines(live.current, from, to, by);
    if (next) show(next, lineStart(editorText(next), to + by) + selection.end - lineStart(text, to));
  }

  async function insertPhoto(photo: { uri: string; mimeType?: string | null }) {
    const memberId = activeMemberId();
    if (!memberId) return;
    const saved = await addNotePhoto(memberId, photo.uri, photo.mimeType ?? "image/jpeg");
    const widest = window.width - insets.left - insets.right - 40;
    const scale = Math.min(1, widest / saved.width, PHOTO_MAX_HEIGHT / saved.height);
    const size = { width: Math.round(saved.width * scale), height: Math.round(saved.height * scale) };
    const added = addPhoto(live.current, { uri: saved.uri, ...size }, lineAt(editorText(live.current), selection.end));
    // iPhone scrolls to the caret as the keyboard comes up, so that waits until the page has grown to fit the photo.
    editor.current?.blur();
    show(added.html, lineStart(editorText(added.html), added.line));
    setTimeout(() => editor.current?.focus(), PHOTO_SETTLES_MS);
  }
  const photoFailed = () => Alert.alert("Couldn't add that photo", "Try again, or choose a different one.");

  async function choosePhotos() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
    if (!res.canceled && res.assets[0]) await insertPhoto(res.assets[0]);
  }
  async function takePhoto() {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      Alert.alert("Camera access is off", "Allow the camera to add a photo to your note.", [
        { text: "Not now", style: "cancel" },
        { text: "Open Settings", onPress: () => void Linking.openSettings() },
      ]);
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 });
    if (!res.canceled && res.assets[0]) await insertPhoto(res.assets[0]);
  }
  const photoMenu = () =>
    choose(undefined, [
      { label: "Choose a photo", run: () => void choosePhotos().catch(photoFailed) },
      { label: "Take a photo", run: () => void takePhoto().catch(photoFailed) },
    ]);

  const share = () => void save().then(() => router.push({ pathname: "/share-verse", params: { note: id } }));
  const more = () =>
    choose(undefined, [
      { label: "Add verse", run: addVerse },
      { label: "Delete note", destructive: true, run: remove },
    ]);

  function remove() {
    Alert.alert("Delete this note?", "It can't be brought back.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          removed.current = true;
          void deleteNote(id).then(() => router.back());
        },
      },
    ]);
  }

  function done() {
    editor.current?.blur();
    void save();
  }

  // ── Verses ────────────────────────────────────────────────────────────────
  // Looked up once typing stops, not at every key.
  const settled = useSettled(html);
  const refs = useMemo(() => {
    const { title, body } = plainNote(settled);
    const seen = new Set<string>();
    return findReferences(`${title}\n${body}`)
      .filter((r) => (seen.has(r.passageId) ? false : (seen.add(r.passageId), true)))
      .slice(0, MAX_CARDS);
  }, [settled]);
  const blank = isBlankNote(html);

  // The bar sits just over the keyboard, or over the home indicator with a real keyboard plugged in.
  const barBottom = (Platform.OS === "ios" ? Math.max(overlap, insets.bottom) : 0) + 8;
  const under = editing ? barBottom + TOOLBAR_HEIGHT + 12 : insets.bottom + 24;

  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== "ios"} style={{ flex: 1, backgroundColor: t.bg }}>
      {/* The bar is placed from the bottom of this, which stops at the keyboard on Android. */}
      <View style={{ flex: 1 }}>
        <ScrollView
          // On iPhone the page runs on behind the bar and keyboard, and scrolls clear of them.
          // Android only keeps the caret inside the page itself, so there the page ends above the bar.
          style={{ marginBottom: Platform.OS !== "ios" && editing ? under : 0 }}
          contentInset={{ bottom: under }}
          scrollIndicatorInsets={{ bottom: under }}
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 68, paddingHorizontal: 20, paddingBottom: Platform.OS === "ios" || editing ? 0 : under }}
          keyboardShouldPersistTaps="always"
          keyboardDismissMode="interactive"
        >
          <EnrichedTextInput
            ref={editor}
            defaultValue={photosForShowing(first, Paths.document.uri)}
            autoFocus={startsBlank || !note.body}
            accessibilityLabel="Note"
            scrollEnabled={false}
            cursorColor={t.accent}
            selectionColor={t.accent}
            textShortcuts={SHORTCUTS}
            mentionIndicators={[]}
            htmlStyle={{
              h1: { fontSize: 28, bold: true },
              h2: { fontSize: 22, bold: true },
              h3: { fontSize: 18, bold: true },
              a: { color: t.tint, textDecorationLine: "underline" },
              blockquote: { borderColor: t.accent, borderWidth: 3, gapWidth: 12, color: t.muted },
              ul: { bulletColor: t.text, bulletSize: 6, marginLeft: 8, gapWidth: 12 },
              ol: { markerColor: t.text, marginLeft: 8, gapWidth: 10 },
              ulCheckbox: { boxColor: t.accent, boxSize: 22, marginLeft: 0, gapWidth: 12 },
            }}
            style={{ fontSize: 17, lineHeight: 25, color: t.text }}
            onFocus={() => {
              setFocused(true);
              // An empty line can't be saved as a title, so a blank note is put back to one as you start it.
              if (isBlankNote(live.current) && !state?.h1.isActive) editor.current?.toggleH1();
            }}
            onBlur={() => setFocused(false)}
            onChangeHtml={(e) => changed(e.nativeEvent.value)}
            onChangeState={(e) => setState(e.nativeEvent)}
            onChangeSelection={(e) => setSelection(e.nativeEvent)}
            onLinkDetected={setLink}
            onPasteImages={(e) => {
              const [image] = e.nativeEvent.images;
              if (image) void insertPhoto({ uri: image.uri, mimeType: image.type }).catch(photoFailed);
            }}
          />
          {refs.length ? (
            <View style={{ gap: 6, paddingTop: 28, paddingBottom: 16 }}>
              <SectionLabel>Verses in this note</SectionLabel>
              {refs.map((r) => (
                <VerseCard key={r.passageId} verse={{ passageId: r.passageId, bibleId: 0, label: r.label }} tones={{ text: t.text, soft: t.muted, panel: t.fill, name: t.tint }} />
              ))}
            </View>
          ) : null}
          {/* The rest of the page: a tap there carries on writing. */}
          <Pressable accessible={false} onPress={() => editor.current?.focus()} style={{ flex: 1, minHeight: 80 }} />
        </ScrollView>

        <LinearGradient pointerEvents="none" colors={[t.bg, t.bg, withAlpha(t.bg, 0)]} locations={[0, 0.5, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top + 66 }} />
        <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 6 - HEADER_LIFT, left: insets.left + 16, right: insets.right + 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
          <BackButton />
          <View pointerEvents="none" style={{ flex: 1 }} />
          <GlassSurface interactive style={[{ height: 44, borderRadius: 22, flexDirection: "row", paddingHorizontal: 4 }, t.shadow]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Share to a chat" accessibilityState={{ disabled: blank }} disabled={blank} onPress={share} style={{ width: 48, height: 44, alignItems: "center", justifyContent: "center", opacity: blank ? 0.35 : 1 }}>
              <Icon name="share" size={22} color={t.text} strokeWidth={1.9} />
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="More" onPress={more} style={{ width: 48, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="more" size={24} color={t.text} strokeWidth={2.6} />
            </Pressable>
          </GlassSurface>
          {editing ? (
            <PressableScale accessibilityRole="button" accessibilityLabel="Done" onPress={done} hitSlop={4} scaleTo={0.9}>
              <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: t.accent }}>
                <Icon name="check" size={22} color={t.onAccent} strokeWidth={2.6} />
              </View>
            </PressableScale>
          ) : null}
        </View>

        {editing ? (
          <View pointerEvents="box-none" style={{ position: "absolute", left: insets.left + 8, right: insets.right + 8, bottom: barBottom }}>
            <NoteToolbar editor={editor} state={state} selection={selection} link={link} onPhoto={photoMenu} onVerse={addVerse} onMove={move} onLinking={setLinking} />
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
