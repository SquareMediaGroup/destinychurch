// A PDF from a chat, on its own page. The file is downloaded and shown from the
// phone: the link to it is private and short-lived, so it isn't opened in a
// browser, whose Share button would pass that link on. Share here sends the file.
// iPhone only: Android's web view can't draw a PDF, so it opens in the browser there.
//
// Params: groupId, messageId.

import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { WebView } from "react-native-webview";
import { withChatLock } from "@/components/ChatLockGate";
import { Icon } from "@/components/Icon";
import { usePageSheetPadding } from "@/components/Sheet";
import { ErrorState, ModalHeader } from "@/components/ui";
import { downloadAttachment, shareFile } from "@/lib/media";
import { useGroupMedia, useMessages } from "@/lib/queries";
import { refreshAttachmentUrls } from "@/lib/useConversation";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default withChatLock(Document);

function Document() {
  const t = useTheme();
  const padding = usePageSheetPadding();
  const { groupId, messageId } = useLocalSearchParams<{ groupId: string; messageId: string }>();
  const inChat = useMessages(groupId).data?.messages.find((m) => m.id === Number(messageId));
  const inMedia = useGroupMedia(groupId, { fetch: false }).data?.messages.find((m) => m.id === Number(messageId));
  const message = inChat ?? inMedia;
  const [file, setFile] = useState<Awaited<ReturnType<typeof downloadAttachment>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const attachment = message?.attachment;
  const attachmentId = attachment?.id;

  useEffect(() => {
    if (!message?.attachment) return;
    let gone = false;
    const a = message.attachment;
    void (async () => {
      try {
        // Always a fresh link: the one in the cache may have run out.
        const url = (await refreshAttachmentUrls(groupId, [{ ...message, attachment: { ...a, url: null } }])).get(a.id) ?? a.url;
        if (!url) throw new Error("Couldn't open that file. Try again.");
        const got = await downloadAttachment(url, a.id, a.mimeType);
        if (!gone) setFile(got);
      } catch (err) {
        if (!gone) setError(errorMessage(err, "Couldn't open that file. Try again."));
      }
    })();
    return () => {
      gone = true;
    };
    // Once per file and try; the message object changes with every new link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, attachmentId, attempt]);

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped, paddingTop: padding.paddingTop }}>
      <View style={{ paddingHorizontal: 16 }}>
        <ModalHeader title="Document" />
        {file && attachment ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share this document"
            onPress={() => void shareFile(file, attachment.mimeType).catch((err) => setError(errorMessage(err, "Couldn't share that file. Try again.")))}
            style={{ position: "absolute", right: 16, top: 6, width: 44, height: 44, borderRadius: 22, backgroundColor: t.fill, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name="share" size={18} color={t.text} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>
      {error || !message ? (
        <ErrorState
          message={error ?? "This file isn't here any more."}
          onRetry={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : file ? (
        // A PDF takes a moment to draw, so the spinner stays until it has.
        <WebView
          startInLoadingState
          renderLoading={() => (
            <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", backgroundColor: t.grouped }]}>
              <ActivityIndicator color={t.tint} />
            </View>
          )}
          source={{ uri: file.uri }}
          originWhitelist={["file://*"]}
          allowingReadAccessToURL={file.uri}
          style={{ flex: 1, backgroundColor: t.grouped }}
        />
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={t.tint} />
        </View>
      )}
    </View>
  );
}
