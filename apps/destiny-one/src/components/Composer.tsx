// The message composer: attach (image or PDF, 20 MB) from files or the photo
// library, take a photo with the camera from the + menu (Apple's own menu and
// camera on iPhone, AttachMenu.ios.tsx; ours on Android, AttachSheet.tsx. Every image is re-encoded first so no
// location or other hidden details leave the phone: src/lib/cleanImage.ts), a
// glass text field, the reply bar,
// and the send button that swaps in for the attach shortcut once there's text.

import { forwardRef, useEffect, useRef, useState } from "react";
import { Alert, Animated, Linking, PanResponder, Pressable, Text, TextInput, View, type TextInputInstance, type ViewInstance } from "react-native";
import * as Clipboard from "expo-clipboard";
import { File, Paths } from "expo-file-system";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { ATTACHMENT_MIME_TYPES, MAX_ATTACHMENT_BYTES, MAX_MESSAGE_LENGTH, MAX_VIDEO_BYTES, MAX_VIDEO_MS, STANDARD_VIDEO_BYTES, VIDEO_MIME_TYPES, mentionQuery, mentionSuggestions, type Mentionable } from "@destiny/shared";
import { AttachMenu } from "@/components/AttachMenu";
import { AttachSheet, type MenuAnchor } from "@/components/AttachSheet";
import { GlassSurface } from "@/components/GlassSurface";
import { Icon } from "@/components/Icon";
import { Appear, PressableScale } from "@/components/Motion";
import { SendAsMenu } from "@/components/SendAsMenu";
import { VoiceRecorder, type VoiceRecorderHandle } from "@/components/VoiceNote";
import { Avatar } from "@/components/ui";
import type { Account } from "@/lib/accounts";
import { cleanImage } from "@/lib/cleanImage";
import { cleanVideo } from "@/lib/cleanVideo";
import { haptic } from "@/lib/haptics";
import { dataSettings } from "@/state/dataSettings";
import { ORANGE, useTheme } from "@/theme/tokens";

/** Photos sent in one go, the same as from another app's share sheet. */
const MAX_PHOTOS = 5;

/** How far (points) the finger slides left to cancel / up to lock, and what counts as a tap. */
const CANCEL_SLIDE = 110;
const LOCK_SLIDE = 70;
const TAP_MS = 400;

export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
  size: number | null;
  /** Voice notes: the length in milliseconds. */
  durationMs?: number;
}

interface Props {
  replying: { name: string; text: string } | null;
  onCancelReply: () => void;
  /**
   * Editing one of my messages: the box holds its text, Send becomes a tick
   * that saves it, and attaching is off. The parent remounts the composer
   * (a new `key`) going into and out of this, with `initialText` to match.
   */
  editing?: { text: string } | null;
  onCancelEdit?: () => void;
  onSend: (text: string) => void;
  onAttach: (file: PickedFile) => void;
  onAttachPoll: () => void;
  onAttachEvent: () => void;
  onAttachPrayer?: () => void;
  onAttachVerse?: () => void;
  onError: (message: string) => void;
  /** Holding Send: which other signed-in accounts could send this instead. Omit to turn the hold off. */
  loadSendAsOptions?: () => Promise<Account[]>;
  /** The chosen account sends `text`. Resolves once sent, or throws. */
  onSendAs?: (account: Account, text: string) => Promise<void>;
  /** Holding Send: schedule this text for later (leaders and admins). Omit where scheduling isn't allowed. */
  onSchedule?: (text: string) => void;
  /** What's in the box when it opens (a saved draft). */
  initialText?: string;
  /** Every change to the text, so it can be kept as a draft. */
  onTextChange?: (text: string) => void;
  /** People who can be @mentioned (the group's other members). Typing "@" suggests them. */
  mentionables?: Mentionable[];
  /** Text only: no attach button and no voice notes (the chat with DestinyAI, which only reads text). */
  textOnly?: boolean;
  /** The empty box's hint. Defaults to "Message". */
  placeholder?: string;
}

export const Composer = forwardRef<TextInputInstance, Props>(function Composer({ replying, onCancelReply, editing, onCancelEdit, onSend, onAttach, onAttachPoll, onAttachEvent, onAttachPrayer, onAttachVerse, onError, loadSendAsOptions, onSendAs, onSchedule, initialText, onTextChange, mentionables, textOnly, placeholder = "Message" }, ref) {
  const t = useTheme();
  const [draft, setDraftState] = useState(initialText ?? "");
  const setDraft = (text: string) => {
    setDraftState(text);
    onTextChange?.(text);
  };
  const [sheetOpen, setSheetOpen] = useState(false);
  // Where the + button is, so the menu grows out of it; and its spin to a × while the menu is open.
  const plusRef = useRef<ViewInstance>(null);
  const [anchor, setAnchor] = useState<MenuAnchor | null>(null);
  const [plusTurn] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(plusTurn, { toValue: sheetOpen ? 1 : 0, stiffness: 420, damping: 24, mass: 1, useNativeDriver: true }).start();
  }, [sheetOpen, plusTurn]);
  // Voice recording: "held" while the finger is down on the microphone,
  // "locked" once slid up (hands-free).
  const [recording, setRecording] = useState<null | "held" | "locked">(null);
  const recorder = useRef<VoiceRecorderHandle>(null);
  const slideX = useRef(new Animated.Value(0)).current;
  const hold = useRef({ at: 0, over: false });
  const mic = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        hold.current = { at: Date.now(), over: false };
        slideX.setValue(0);
        setRecording("held");
      },
      onPanResponderMove: (_e, g) => {
        if (hold.current.over) return;
        slideX.setValue(Math.min(0, g.dx));
        if (g.dx < -CANCEL_SLIDE) {
          // Slid away: cancel without waiting for the finger to lift.
          hold.current.over = true;
          void recorder.current?.finish(false);
        } else if (g.dy < -LOCK_SLIDE) {
          hold.current.over = true;
          haptic.tick();
          setRecording("locked");
        }
      },
      onPanResponderRelease: () => {
        if (hold.current.over) return;
        hold.current.over = true;
        if (Date.now() - hold.current.at < TAP_MS) onErrorRef.current("Hold to record, release to send.");
        void recorder.current?.finish(true);
      },
      // The system took the touch (a permission alert, a call): stop quietly.
      onPanResponderTerminate: () => {
        if (hold.current.over) return;
        hold.current.over = true;
        void recorder.current?.finish(false);
      },
    }),
  ).current;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  // Where the cursor is, to spot an "@name" being typed.
  const [cursor, setCursor] = useState(draft.length);
  const typing = mentionables?.length ? mentionQuery(draft, cursor) : null;
  const suggestions = typing ? mentionSuggestions(typing.query, mentionables ?? []) : [];

  /** Swap the "@par" being typed for the whole "@Name " and carry on. */
  function pickMention(person: Mentionable) {
    if (!typing) return;
    haptic.selection();
    const insert = `@${person.displayName} `;
    const next = (draft.slice(0, typing.start) + insert + draft.slice(cursor)).slice(0, MAX_MESSAGE_LENGTH);
    setDraft(next);
    setCursor(typing.start + insert.length);
  }
  const [sendAsMenu, setSendAsMenu] = useState<{ text: string; options: Account[]; checking: boolean } | null>(null);
  const hasText = draft.trim().length > 0;
  // While editing, Save only lights up once the text actually differs.
  const canSend = hasText && (!editing || draft.trim() !== editing.text.trim());

  async function acceptAsset(a: { uri: string; name: string; mimeType: string; size: number | null }) {
    if (!(ATTACHMENT_MIME_TYPES as readonly string[]).includes(a.mimeType)) {
      onError("You can send photos and PDFs.");
      return;
    }
    if (a.mimeType.startsWith("image/")) {
      // A fresh copy with no hidden details (above all, no GPS location).
      try {
        const clean = await cleanImage(a.uri, a.name, a.mimeType, { quality: dataSettings.get().uploadQuality });
        onAttach({ uri: clean.uri, name: clean.name, mimeType: clean.mimeType, size: null });
      } catch {
        onError("Couldn't prepare that photo. Try another one.");
      }
      return;
    }
    if (a.size != null && a.size > MAX_ATTACHMENT_BYTES) {
      onError("Files can be up to 20 MB.");
      return;
    }
    onAttach(a);
  }

  async function pickFile() {
    const res = await DocumentPicker.getDocumentAsync({ type: [...ATTACHMENT_MIME_TYPES], copyToCacheDirectory: true, multiple: false });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    await acceptAsset({ uri: a.uri, name: a.name, mimeType: a.mimeType ?? "", size: a.size ?? null });
  }

  function imagePickerAsset(a: ImagePicker.ImagePickerAsset, fallbackName: string) {
    const mimeType = a.mimeType ?? (a.uri.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg");
    return acceptAsset({ uri: a.uri, name: a.fileName ?? fallbackName, mimeType, size: a.fileSize ?? null });
  }

  async function pickPhoto() {
    // No permission request: the system photo picker runs out of process and needs none.
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsMultipleSelection: true, selectionLimit: MAX_PHOTOS, orderedSelection: true });
    if (res.canceled) return;
    // Android's older pickers don't hold to the limit.
    for (const a of res.assets.slice(0, MAX_PHOTOS)) await imagePickerAsset(a, "Photo.jpg");
  }

  /** A photo copied in another app. iPhone asks before we may read it. */
  async function pastePhoto() {
    const image = (await Clipboard.hasImageAsync()) ? await Clipboard.getImageAsync({ format: "jpeg", jpegQuality: 1 }) : null;
    if (!image) {
      onError("There's no photo to paste. Copy one first.");
      return;
    }
    const file = new File(Paths.cache, `pasted-${Date.now()}.jpg`);
    file.write(image.data.replace(/^data:[^,]*,/, ""), { encoding: "base64" });
    await acceptAsset({ uri: file.uri, name: "Photo.jpg", mimeType: "image/jpeg", size: null });
  }

  /** iPhone: Apple's own camera, full screen, with its own Retake and Use Photo. */
  async function takePhoto() {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) {
      Alert.alert("Camera access is off", "Allow the camera to take a photo to send in a chat.", [
        { text: "Not now", style: "cancel" },
        { text: "Open Settings", onPress: () => void Linking.openSettings() },
      ]);
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 });
    if (res.canceled || !res.assets[0]) return;
    await imagePickerAsset(res.assets[0], "Photo.jpg");
  }

  const openCamera = () => void takePhoto().catch(() => onError("Couldn't open the camera. Try again."));
  const openPhotos = () => void pickPhoto().catch(() => onError("Couldn't open your photos. Try again."));
  const openPaste = () => void pastePhoto().catch(() => onError("Couldn't paste that photo. Try again."));
  const openVideos = () => void pickVideo().catch(() => onError("Couldn't open your videos. Try again."));
  const openFiles = () => void pickFile().catch(() => onError("Couldn't open your files. Try again."));

  /**
   * A video from the library. On iOS the system shrinks it to 1080p (720p on the
   * Standard upload quality) while it is picked, so a 4K clip arrives small
   * enough to send. Android has no such option, so a video that is still over
   * the limit is refused with a message instead.
   */
  async function pickVideo() {
    const quality = dataSettings.get().uploadQuality;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["videos"],
      videoExportPreset: quality === "hd" ? ImagePicker.VideoExportPreset.H264_1920x1080 : ImagePicker.VideoExportPreset.H264_1280x720,
    });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    const limit = quality === "hd" ? MAX_VIDEO_BYTES : STANDARD_VIDEO_BYTES;
    const mb = (n: number) => `${Math.round(n / (1024 * 1024))} MB`;
    if (!a.duration) {
      onError("Couldn't read that video. Try another one.");
      return;
    }
    if (a.duration > MAX_VIDEO_MS) {
      onError("Videos can be up to 3 minutes. Trim it in Photos first.");
      return;
    }
    if (a.fileSize != null && a.fileSize > limit) {
      onError(
        `That video is ${mb(a.fileSize)} after shrinking. Videos can be up to ${mb(limit)}${quality === "hd" ? "" : " on Standard quality (choose HD in Storage and data for up to 150 MB)"}. Trim it in Photos first.`,
      );
      return;
    }
    // Out come the hidden details (above all, the GPS location).
    try {
      await cleanVideo(a.uri);
    } catch {
      onError("Couldn't prepare that video. Try another one.");
      return;
    }
    const mimeType = (VIDEO_MIME_TYPES as readonly string[]).includes(a.mimeType ?? "") ? a.mimeType! : "video/mp4";
    onAttach({ uri: a.uri, name: a.fileName ?? "Video.mp4", mimeType, size: a.fileSize ?? null, durationMs: Math.round(a.duration) });
  }

  /** Holding Send: offer Schedule, and the other signed-in accounts that can send this message. */
  async function openSendMenu() {
    const text = draft.trim();
    const canSendAs = !!loadSendAsOptions && !!onSendAs;
    if (!text || (!canSendAs && !onSchedule)) return;
    haptic.press();
    setSendAsMenu({ text, options: [], checking: canSendAs });
    if (!canSendAs) return;
    const options = await loadSendAsOptions().catch(() => []);
    setSendAsMenu((menu) => (menu && menu.text === text ? { text, options, checking: false } : menu));
  }

  async function pickSendAs(account: Account) {
    const text = sendAsMenu?.text;
    setSendAsMenu(null);
    if (!text || !onSendAs) return;
    haptic.selection();
    try {
      await onSendAs(account, text);
      setDraft("");
      haptic.sent();
    } catch (err) {
      haptic.error();
      onError(`Couldn't send as ${account.displayName}. ${err instanceof Error ? err.message : ""}`.trim());
    }
  }

  function send() {
    const text = draft.trim();
    if (!text || !canSend) return;
    haptic.sent();
    onSend(text);
    setDraft("");
  }

  return (
    <View style={{ gap: 8 }}>
      {replying ? (
        <Appear key={`${replying.name}:${replying.text}`} from={{ y: 16, scale: 0.96 }}>
        <GlassSurface style={{ marginLeft: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingLeft: 14, paddingRight: 8, borderRadius: 18 }}>
          <Icon name="reply" size={16} color={t.tint} strokeWidth={2.2} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: t.tint }}>Replying to {replying.name}</Text>
            <Text numberOfLines={1} style={{ fontSize: 14, color: t.muted }}>
              {replying.text}
            </Text>
          </View>
          <PressableScale accessibilityRole="button" onPress={onCancelReply} hitSlop={8} accessibilityLabel="Cancel reply" scaleTo={0.85} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: t.fill, alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={12} color={t.muted} strokeWidth={3} />
          </PressableScale>
        </GlassSurface>
        </Appear>
      ) : null}
      {editing ? (
        <Appear key="editing" from={{ y: 16, scale: 0.96 }}>
          <GlassSurface style={{ marginLeft: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingLeft: 14, paddingRight: 8, borderRadius: 18 }}>
            <Icon name="pencil" size={16} color={t.tint} strokeWidth={2.2} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 13, fontWeight: "600", color: t.tint }}>Editing message</Text>
              <Text numberOfLines={1} style={{ fontSize: 14, color: t.muted }}>
                {editing.text}
              </Text>
            </View>
            <PressableScale accessibilityRole="button" onPress={onCancelEdit} hitSlop={8} accessibilityLabel="Cancel editing" scaleTo={0.85} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: t.fill, alignItems: "center", justifyContent: "center" }}>
              <Icon name="close" size={12} color={t.muted} strokeWidth={3} />
            </PressableScale>
          </GlassSurface>
        </Appear>
      ) : null}

      {suggestions.length ? (
        <Appear key="mentions" from={{ y: 12, scale: 0.97 }}>
          <GlassSurface style={{ marginLeft: 52, borderRadius: 18, paddingVertical: 4, overflow: "hidden" }}>
            {suggestions.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => pickMention(p)}
                accessibilityRole="button"
                accessibilityLabel={`Mention ${p.displayName}`}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7, paddingHorizontal: 12, backgroundColor: pressed ? t.fill : "transparent" })}
              >
                <Avatar name={p.displayName} size={28} />
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, color: t.text }}>{p.displayName}</Text>
              </Pressable>
            ))}
          </GlassSurface>
        </Appear>
      ) : null}

      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
        {recording === "held" ? (
          <Appear key="lock-hint" from={{ y: 12, scale: 0.9 }} style={{ position: "absolute", right: 6, bottom: 64 }}>
            <GlassSurface style={{ width: 40, height: 72, borderRadius: 20, alignItems: "center", justifyContent: "center", gap: 6 }}>
              <Icon name="lock" size={17} color={t.text} strokeWidth={2} />
              <Icon name="updown" size={15} color={t.subtle} strokeWidth={2} />
            </GlassSurface>
          </Appear>
        ) : null}
        {textOnly ? null : AttachMenu ? (
          <AttachMenu
            disabled={!!editing}
            onCamera={openCamera}
            onPhotos={openPhotos}
            onPastePhoto={openPaste}
            onVideo={openVideos}
            onDocument={openFiles}
            onPoll={onAttachPoll}
            onEvent={onAttachEvent}
            onVerse={onAttachVerse}
            onPrayer={onAttachPrayer}
          />
        ) : <View ref={plusRef} collapsable={false}><PressableScale
          onPress={() => {
            plusRef.current?.measureInWindow((x, y, width, height) => {
              setAnchor({ x, y, width, height });
              setSheetOpen(true);
            });
          }}
          disabled={!!editing}
          style={{ opacity: editing ? 0.35 : 1 }}
          scaleTo={0.88}
          accessibilityRole="button"
          accessibilityLabel="Add to message"
          accessibilityState={{ disabled: !!editing }}
        >
          {({ pressed }) => (
            <GlassSurface interactive style={[{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.75 : 1 }, t.shadow]}>
              <Animated.View style={{ transform: [{ rotate: plusTurn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "45deg"] }) }] }}>
                <Icon name="plus" size={22} color={t.text} />
              </Animated.View>
            </GlassSurface>
          )}
        </PressableScale></View>}

        <View style={{ flex: 1 }}>
          <GlassSurface style={{ minHeight: 41, borderRadius: 21.5, flexDirection: "row", alignItems: "flex-end", gap: 6, paddingLeft: 16, paddingRight: 4, paddingVertical: 4 }}>
            {recording ? (
              <VoiceRecorder
                controlRef={recorder}
                locked={recording === "locked"}
                slideX={slideX}
                onDone={(voice) => {
                  setRecording(null);
                  slideX.setValue(0);
                  if (voice) onAttach(voice);
                }}
              />
            ) : null}
            <TextInput
              ref={ref}
              value={draft}
              onChangeText={(v) => setDraft(v.slice(0, MAX_MESSAGE_LENGTH))}
              onSelectionChange={(e) => setCursor(e.nativeEvent.selection.end)}
              placeholder={placeholder}
              placeholderTextColor={t.subtle}
              selectionColor={ORANGE}
              multiline
              maxLength={MAX_MESSAGE_LENGTH}
              accessibilityLabel={placeholder}
              maxFontSizeMultiplier={1.6}
              style={recording ? { display: "none" } : { flex: 1, minHeight: 33, maxHeight: 140, fontSize: 17, color: t.text, paddingTop: 7, paddingBottom: 7 }}
            />
            {/* Send and the microphone trade places with a pop as the draft fills or empties. */}
            {editing ? (
              <Appear key="save" from={{ scale: 0.3 }}>
                <PressableScale onPress={send} disabled={!canSend} hitSlop={6} scaleTo={0.82} accessibilityRole="button" accessibilityLabel="Save edit" accessibilityState={{ disabled: !canSend }}
                  style={{ width: 33, height: 33, borderRadius: 17, backgroundColor: canSend ? t.send : t.fill, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="check" size={17} color={canSend ? t.onSend : t.subtle} strokeWidth={2.8} />
                </PressableScale>
              </Appear>
            ) : hasText ? (
              <Appear key="send" from={{ scale: 0.3 }}>
                <PressableScale onPress={send} onLongPress={(loadSendAsOptions && onSendAs) || onSchedule ? () => void openSendMenu() : undefined} delayLongPress={350} hitSlop={6} scaleTo={0.82} accessibilityRole="button" accessibilityLabel="Send" accessibilityHint={onSchedule && loadSendAsOptions ? "Hold to schedule, or send as another account" : onSchedule ? "Hold to schedule" : loadSendAsOptions ? "Hold to send as another account" : undefined} style={{ width: 33, height: 33, borderRadius: 17, backgroundColor: t.send, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="send" size={17} color={t.onSend} strokeWidth={2.8} />
                </PressableScale>
              </Appear>
            ) : recording === "locked" ? (
              <Appear key="locked-send" from={{ scale: 0.3 }}>
                <PressableScale onPress={() => void recorder.current?.finish(true)} hitSlop={6} scaleTo={0.82} accessibilityRole="button" accessibilityLabel="Send voice message" style={{ width: 33, height: 33, borderRadius: 17, backgroundColor: t.send, alignItems: "center", justifyContent: "center" }}>
                  <Icon name="send" size={17} color={t.onSend} strokeWidth={2.8} />
                </PressableScale>
              </Appear>
            ) : textOnly ? (
              <View style={{ width: 33, height: 33, borderRadius: 17, backgroundColor: t.fill, alignItems: "center", justifyContent: "center" }}>
                <Icon name="send" size={17} color={t.subtle} strokeWidth={2.8} />
              </View>
            ) : (
              <Appear key="mic" from={{ scale: 0.5 }}>
                {/* Hold to record. The same view keeps the touch for the whole hold, so it stays put while the text field swaps to the recorder. */}
                <View
                  {...mic.panHandlers}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel="Record a voice message"
                  accessibilityHint="Double tap to start recording"
                  accessibilityActions={[{ name: "activate" }]}
                  onAccessibilityAction={() => {
                    hold.current = { at: Date.now(), over: true };
                    setRecording("locked");
                  }}
                  style={{ width: 33, height: 33, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: recording ? ORANGE : "transparent", transform: [{ scale: recording ? 1.7 : 1 }] }}
                >
                  <Icon name="mic" size={21} color={recording ? t.onAccent : t.subtle} strokeWidth={1.9} />
                </View>
              </Appear>
            )}
          </GlassSurface>
        </View>
      </View>

      {sendAsMenu ? (
        <SendAsMenu
          options={sendAsMenu.options}
          checking={sendAsMenu.checking}
          showAccounts={!!loadSendAsOptions && !!onSendAs}
          onPick={(a) => void pickSendAs(a)}
          onSchedule={
            onSchedule
              ? () => {
                  const text = sendAsMenu.text;
                  setSendAsMenu(null);
                  onSchedule(text);
                }
              : undefined
          }
          onClose={() => setSendAsMenu(null)}
        />
      ) : null}

      {AttachMenu ? null : <AttachSheet
        visible={sheetOpen}
        anchor={anchor}
        onClose={() => setSheetOpen(false)}
        onPhotos={() => {
          setSheetOpen(false);
          // Let the sheet close first.
          setTimeout(openPhotos, 350);
        }}
        onVideo={() => {
          setSheetOpen(false);
          setTimeout(openVideos, 350);
        }}
        onPhoto={(uri) => {
          setSheetOpen(false);
          void acceptAsset({ uri, name: "Photo.jpg", mimeType: "image/jpeg", size: null });
        }}
        onDocument={() => {
          setSheetOpen(false);
          setTimeout(openFiles, 350);
        }}
        onPoll={() => {
          setSheetOpen(false);
          onAttachPoll();
        }}
        onEvent={() => {
          setSheetOpen(false);
          onAttachEvent();
        }}
        onVerse={
          onAttachVerse
            ? () => {
                setSheetOpen(false);
                onAttachVerse();
              }
            : undefined
        }
        onPrayer={
          onAttachPrayer
            ? () => {
                setSheetOpen(false);
                onAttachPrayer();
              }
            : undefined
        }
      />}
    </View>
  );
});
