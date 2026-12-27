// One sermon note, laid out like Apple Notes: a page you type straight on to,
// whose first line is the title, with the formatting bar over the keyboard
// while you write and a tick to finish. Type a verse and its words go in under
// that line (lib/noteVerses.ts); longer passages show as cards at the end. With
// a sermon playing, the clock marks a line with that moment, and tapping it
// plays from there (lib/noteMoments.ts). Share sends the words to a chat.
//
// The editor is the phone's own text view (react-native-enriched-html). It
// holds the note while you type and reports each change as HTML; we save that a
// moment after typing stops, and on leaving.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { Paths } from "expo-file-system";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { EnrichedTextInput, type EnrichedTextInputInstance, type HtmlStyle, type OnChangeStateEvent, type OnLinkDetected } from "react-native-enriched-html";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { findReferences } from "@destiny/shared";
import { GlassSurface } from "@/components/GlassSurface";
import { Icon } from "@/components/Icon";
import { MiniPlayer } from "@/components/MiniPlayer";
import { PressableScale } from "@/components/Motion";
import { NoteToolbar, TOOLBAR_HEIGHT } from "@/components/NoteToolbar";
import { HEADER_LIFT } from "@/components/ScreenInsets";
import { VerseCard } from "@/components/VerseCard";
import { BackButton, SectionLabel, withAlpha } from "@/components/ui";
import { activeMemberId } from "@/lib/accounts";
import { getPassage } from "@/lib/bible";
import { choose } from "@/lib/choose";
import { playClock } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { addPhoto, editorText, isBlankNote, lineAt, lineEnd, lineStart, moveLines, photosForSaving, photosForShowing, plainNote, readLines, sameNote } from "@/lib/noteHtml";
import { momentAt, stampLine, type Moment } from "@/lib/noteMoments";
import { addNotePhoto } from "@/lib/notePhotos";
import { MAX_WORDS, placeVerse, versesIn, versesToPlace, type PlacedVerse } from "@/lib/noteVerses";
import { getEpisode } from "@/lib/queries";
import { useKeyboardOverlap } from "@/lib/useKeyboardOverlap";
import { useSettled } from "@/lib/useSettled";
import { binNote, deleteNotes, getNote, noteHtml, pinNote, saveNote, tidyNotePhotos, useNotes, type SermonNote } from "@/state/notes";
import { useMoveNote } from "@/lib/useMoveNote";
import { player, useOpenEpisode } from "@/state/player";
import { useTheme } from "@/theme/tokens";

const MAX_CARDS = 10;
const NO_MENTIONS: string[] = [];
const SAVE_AFTER_MS = 600;
/** The tallest a photo is drawn, so one never fills the page. */
const PHOTO_MAX_HEIGHT = 420;
const PHOTO_SETTLES_MS = 200;
/** How long typing pauses before a verse goes in: longer when you're still on its line, as "3:1" may become "3:16". */
const VERSE_AFTER_MS = 700;
const VERSE_ON_LINE_MS = 1600;
/** A tap that opens the keyboard moves the caret just after; by then it's where you tapped. */
const TAP_SETTLES_MS = 150;
const PLAYER_HEIGHT = 56;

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
  // Side insets (iPhone Duo) are already padded for by the root stack.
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
  const episode = useOpenEpisode();
  const moveNote = useMoveNote();
  /** The timestamp the caret is on, to offer playing from it. */
  const [moment, setMoment] = useState<Moment | null>(null);
  const [verses, setVerses] = useState<PlacedVerse[]>(note.verses ?? []);
  const placed = useRef(verses);
  /** References that were there already, or can't go in place: they stay as cards. */
  const leave = useRef<Set<string> | null>(null);
  leave.current ??= new Set(versesToPlace(first, new Set()).map((v) => v.passageId));
  const caret = useRef({ start: 0, end: 0 });
  const changedAt = useRef(0);
  /** Where the page is, to keep your line still on screen when a verse goes in above it. */
  const page = useRef<ScrollViewInstance>(null);
  const scrolled = useRef(0);
  const height = useRef(0);
  const holdLine = useRef(false);

  // ── Saving ────────────────────────────────────────────────────────────────
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const save = useCallback((): Promise<void> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const saved = getNote(id);
    // Opening a note makes the editor report it, which isn't a change to it.
    if (removed.current || !saved || sameNote(live.current, noteHtml(saved))) return Promise.resolve();
    return saveNote(id, live.current, placed.current);
  }, [id]);

  function changed(value: string) {
    live.current = photosForSaving(value);
    changedAt.current = Date.now();
    setHtml(live.current);
    placeSoon();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), SAVE_AFTER_MS);
  }

  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s !== "active" && void save());
    return () => {
      sub.remove();
      // As in Apple Notes, a note with nothing in it isn't kept.
      if (!removed.current && isBlankNote(live.current)) void deleteNotes([id]);
      else void save().then(tidyNotePhotos);
    };
  }, [id, save]);

  /** Puts a changed note in the editor, with the caret at `caret` in its text. */
  const show = useCallback((next: string, at: number) => {
    live.current = next;
    editor.current?.setValue(photosForShowing(next, Paths.document.uri));
    editor.current?.setSelection(at, at);
  }, []);

  // ── Verses in place ───────────────────────────────────────────────────────
  const verseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const placeVerses = useCallback(
    async function place(now = false): Promise<void> {
      const at = caret.current;
      if (removed.current || !editor.current || at.start !== at.end) return;
      const before = live.current;
      const text = editorText(before);
      const line = lineAt(text, at.end);
      const found = versesToPlace(before, new Set([...leave.current!, ...placed.current.map((v) => v.passageId)]));
      // Not under a sentence that's still being written: that waits until you leave the line.
      const next = found.find((v) => now || v.line !== line || (v.alone && Date.now() - changedAt.current >= VERSE_ON_LINE_MS));
      if (!next) {
        if (found.some((v) => v.alone)) verseTimer.current = setTimeout(() => void place(), VERSE_ON_LINE_MS);
        return;
      }
      const passage = await getPassage(next.passageId);
      if (!passage || !editor.current) return; // Offline, say: it shows as a card.
      const again = () => {
        if (verseTimer.current) clearTimeout(verseTimer.current);
        verseTimer.current = setTimeout(() => void place(now), VERSE_AFTER_MS);
      };
      // Typing carried on while the words were fetched. They're kept, so next time is quick.
      if (live.current !== before || caret.current.end !== at.end) return again();
      if (passage.text.length > MAX_WORDS) {
        leave.current!.add(next.passageId);
        return again();
      }
      const source = [passage.reference, passage.abbreviation].filter(Boolean).join(" ");
      const done = placeVerse(before, next.line, { words: passage.text, source });
      placed.current = [...placed.current, { passageId: next.passageId, source, copyright: passage.copyright }];
      setVerses(placed.current);
      const after = editorText(done.html);
      // On the reference itself: carry on under the verse. Anywhere else, stay put.
      const spot = line === next.line ? (next.alone ? lineStart(after, done.next) : at.end) : lineStart(after, line > next.line ? line + done.added : line) + at.end - lineStart(text, line);
      holdLine.current = line > next.line || next.alone;
      show(done.html, spot);
      again();
    },
    [show],
  );
  const placeSoon = useCallback(() => {
    if (verseTimer.current) clearTimeout(verseTimer.current);
    verseTimer.current = setTimeout(() => void placeVerses(), VERSE_AFTER_MS);
  }, [placeVerses]);
  useEffect(() => () => void (verseTimer.current && clearTimeout(verseTimer.current)), []);

  // ── Sermon timestamps ─────────────────────────────────────────────────────
  function stamp() {
    if (!episode) return;
    const position = player.position();
    const text = editorText(live.current);
    const line = lineAt(text, caret.current.end);
    const marked = stampLine(live.current, line, { episodeId: episode.id, at: position }, playClock(position));
    const column = marked.line === line ? caret.current.end - lineStart(text, line) : 0;
    show(marked.html, lineStart(editorText(marked.html), marked.line) + Math.max(0, column + marked.shift));
  }

  async function playFrom(m: Moment) {
    haptic.tick();
    const sermon = episode?.id === m.episodeId ? episode : await getEpisode(m.episodeId);
    if (sermon) void player.play(sermon, m.at);
    else Alert.alert("Couldn't play that moment", "Check your connection and try again. The sermon may have been taken down.");
  }

  function selected(s: { start: number; end: number; text: string }) {
    caret.current = s;
    setSelection(s);
    // While typing past one, it isn't being asked for.
    setMoment(s.start === s.end && Date.now() - changedAt.current > 400 ? momentAt(live.current, s.start) : null);
    placeSoon();
  }

  function opened() {
    setFocused(true);
    // An empty line can't be saved as a title, so a blank note is put back to one as you start it.
    if (isBlankNote(live.current) && !state?.h1.isActive) editor.current?.toggleH1();
    // Reading, a tap on a timestamp plays it rather than starting to edit.
    setTimeout(() => {
      const m = caret.current.start === caret.current.end ? momentAt(live.current, caret.current.start) : null;
      if (!m) return;
      editor.current?.blur();
      void playFrom(m);
    }, TAP_SETTLES_MS);
  }

  // Back from Add verse, which adds to the saved note.
  useFocusEffect(
    useCallback(() => {
      const saved = getNote(id);
      if (!saved || sameNote(noteHtml(saved), live.current)) return;
      const next = noteHtml(saved);
      const before = readLines(live.current);
      const added = readLines(next).findIndex((l, i) => l.inner !== before[i]?.inner);
      show(next, lineEnd(editorText(next), added < 0 ? before.length : added));
      // It was asked for, so its words go in even if they were in the note before.
      const asked = new Set(versesToPlace(next, new Set()).filter((v) => v.line === added).map((v) => v.passageId));
      placed.current = placed.current.filter((v) => !asked.has(v.passageId));
      for (const passageId of asked) leave.current!.delete(passageId);
      const settle = setTimeout(() => void placeVerses(true), VERSE_AFTER_MS);
      return () => clearTimeout(settle);
    }, [id, placeVerses, show]),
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
      { label: getNote(id)?.pinned ? "Unpin" : "Pin to the top", run: () => void pinNote(id, !getNote(id)?.pinned) },
      { label: "Move to a folder", run: () => moveNote(id) },
      { label: "Delete note", destructive: true, run: remove },
    ]);

  function remove() {
    // Saved first, so what comes back from Recently deleted is all of it.
    void save().then(async () => {
      removed.current = true;
      await binNote(id);
      haptic.success();
      router.back();
    });
  }

  function done() {
    editor.current?.blur();
    void placeVerses(true);
    void save();
  }

  // ── Verse cards ────────────────────────────────────────────────────────────────
  // Looked up once typing stops, not at every key.
  const settled = useSettled(html);
  const refs = useMemo(() => {
    const { title, body } = plainNote(settled);
    const seen = new Set(verses.map((v) => v.passageId));
    return findReferences(`${title}\n${body}`)
      .filter((r) => (seen.has(r.passageId) ? false : (seen.add(r.passageId), true)))
      .slice(0, MAX_CARDS);
  }, [settled, verses]);
  const copyright = useMemo(() => [...new Set(versesIn(settled, verses).map((v) => v.copyright?.replace(/\s+/g, " ").trim()).filter(Boolean))].join(" "), [settled, verses]);
  const blank = isBlankNote(html);

  // The same object each time: a new one makes the editor restyle the whole note.
  const look = useMemo<HtmlStyle>(
    () => ({
      h1: { fontSize: 28, bold: true },
      h2: { fontSize: 22, bold: true },
      h3: { fontSize: 18, bold: true },
      a: { color: t.tint, textDecorationLine: "underline" },
      blockquote: { borderColor: t.accent, borderWidth: 3, gapWidth: 12, color: t.muted },
      ul: { bulletColor: t.text, bulletSize: 6, marginLeft: 8, gapWidth: 12 },
      ol: { markerColor: t.text, marginLeft: 8, gapWidth: 10 },
      ulCheckbox: { boxColor: t.accent, boxSize: 22, marginLeft: 0, gapWidth: 12 },
    }),
    [t],
  );

  // The bar sits just over the keyboard, or over the home indicator with a real keyboard plugged in.
  const barBottom = (Platform.OS === "ios" ? Math.max(overlap, insets.bottom) : 0) + 8;
  const under = editing ? barBottom + TOOLBAR_HEIGHT + 12 : insets.bottom + 24 + (episode ? PLAYER_HEIGHT + 8 : 0);

  return (
    <KeyboardAvoidingView behavior="padding" enabled={Platform.OS !== "ios"} style={{ flex: 1, backgroundColor: t.bg }}>
      {/* The bar is placed from the bottom of this, which stops at the keyboard on Android. */}
      <View style={{ flex: 1 }}>
        <ScrollView
          ref={page}
          scrollEventThrottle={16}
          onScroll={(e) => {
            scrolled.current = e.nativeEvent.contentOffset.y;
          }}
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
            mentionIndicators={NO_MENTIONS}
            htmlStyle={look}
            style={{ fontSize: 17, lineHeight: 25, color: t.text }}
            onLayout={(e) => {
              const grew = e.nativeEvent.layout.height - height.current;
              height.current += grew;
              if (holdLine.current && grew > 0) page.current?.scrollTo({ y: scrolled.current + grew, animated: true });
              holdLine.current = false;
            }}
            onFocus={opened}
            onBlur={() => setFocused(false)}
            onChangeHtml={(e) => changed(e.nativeEvent.value)}
            onChangeState={(e) => setState(e.nativeEvent)}
            onChangeSelection={(e) => selected(e.nativeEvent)}
            onLinkDetected={setLink}
            onPasteImages={(e) => {
              const [image] = e.nativeEvent.images;
              if (image) void insertPhoto({ uri: image.uri, mimeType: image.type }).catch(photoFailed);
            }}
          />
          {copyright ? (
            // YouVersion asks for this near the words. A tap opens all of it.
            <Pressable onPress={() => router.push("/bible-copyright")} accessibilityRole="button" accessibilityHint="Opens the full copyright notice" hitSlop={6} style={{ paddingTop: 20 }}>
              <Text numberOfLines={2} style={{ fontSize: 11, lineHeight: 15, color: t.muted }}>{copyright}</Text>
            </Pressable>
          ) : null}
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
        <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 6 - HEADER_LIFT, left: 16, right: 16, flexDirection: "row", alignItems: "center", gap: 12 }}>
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

        {!editing && episode ? (
          <View style={{ position: "absolute", left: 16, right: 16, bottom: Math.max(insets.bottom, 12) + 4 }}>
            <GlassSurface style={[{ height: PLAYER_HEIGHT, borderRadius: PLAYER_HEIGHT / 2, overflow: "hidden" }, t.shadow]}>
              <MiniPlayer />
            </GlassSurface>
          </View>
        ) : null}
        {editing ? (
          <View pointerEvents="box-none" style={{ position: "absolute", left: 8, right: 8, bottom: barBottom, gap: 8 }}>
            {moment && !linking ? (
              <PressableScale accessibilityRole="button" onPress={() => void playFrom(moment)} wrapStyle={{ alignSelf: "center" }}>
                <View style={[{ flexDirection: "row", alignItems: "center", gap: 6, height: 40, borderRadius: 20, paddingHorizontal: 16, backgroundColor: t.accent }, t.shadow]}>
                  <Icon name="play" size={16} color={t.onAccent} strokeWidth={2.4} />
                  <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 16, fontWeight: "600", color: t.onAccent }}>{`Play from ${playClock(moment.at)}`}</Text>
                </View>
              </PressableScale>
            ) : null}
            <NoteToolbar editor={editor} state={state} selection={selection} link={link} onPhoto={photoMenu} onVerse={addVerse} onMoment={episode ? stamp : null} onMove={move} onLinking={setLinking} />
          </View>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
