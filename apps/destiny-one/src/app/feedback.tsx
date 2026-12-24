// D5 Report a problem / Send feedback. Profile's one row opens it with nothing
// picked (they say which it is); Help and a shake open it on a problem. Goes to the
// Destiny One Admins at church (/admin/destiny-one/feedback), not the
// safeguarding team, so the screen points worries about people elsewhere.
// The app version and phone model go with it, to help fix problems. Also
// reached by shaking the phone (src/lib/useShakeToReport.ts), switched off here.

import { useState } from "react";
import { Platform, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Application from "expo-application";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { MAX_FEEDBACK_LENGTH, type D1FeedbackKind } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { PageSheetButtons, usePageSheetPadding } from "@/components/Sheet";
import { Card, Field, FieldLabel, FormError, Lead, ModalHeader, ModalForm, PickRow, PrimaryButton, SecondaryButton, SectionLabel } from "@/components/ui";
import { api } from "@/lib/api";
import { lastErrorId } from "@/lib/sentry";
import { errorMessage } from "@/state/session";
import { shakeToReport, useShakeToReport } from "@/state/shakeToReport";
import { ORANGE, useTheme } from "@/theme/tokens";
import { haptic } from "@/lib/haptics";

const KINDS: { kind: D1FeedbackKind; label: string }[] = [
  { kind: "problem", label: "Something isn't working" },
  { kind: "idea", label: "An idea or other feedback" },
];

function deviceDetails() {
  const version = Constants.expoConfig?.version;
  const build = Application.nativeBuildVersion;
  return {
    appVersion: version ? (build ? `${version} (${build})` : version) : undefined,
    platform: Platform.OS,
    osVersion: Device.osVersion ?? undefined,
    device: Device.modelName ?? undefined,
  };
}

export default function Feedback() {
  const t = useTheme();
  const padding = usePageSheetPadding();
  const params = useLocalSearchParams<{ kind?: string }>();
  const [kind, setKind] = useState<D1FeedbackKind | null>(params.kind === "idea" || params.kind === "problem" ? params.kind : null);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const shakeOn = useShakeToReport();

  async function send() {
    if (!kind) return;
    setBusy(true);
    setError(null);
    try {
      const errorId = kind === "problem" ? (lastErrorId() ?? undefined) : undefined;
      await api.sendFeedback({ kind, body: body.trim(), ...deviceDetails(), errorId });
      haptic.success();
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <View style={{ flex: 1, backgroundColor: t.grouped, ...padding }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 18 }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: t.accentSoft, alignItems: "center", justifyContent: "center" }}>
            <Icon name="check" size={36} color={t.tint} strokeWidth={2.2} />
          </View>
          <Text accessibilityRole="header" style={{ fontSize: 28, fontWeight: "700", color: t.text }}>
            Thanks
          </Text>
          <Lead style={{ textAlign: "center", maxWidth: 300 }}>
            {kind === "problem" ? "The Destiny One team will look into it." : "The Destiny One team will read it."}
          </Lead>
        </View>
        <PageSheetButtons>
          <SecondaryButton label="Done" onPress={() => router.back()} style={{ backgroundColor: t.card }} />
        </PageSheetButtons>
      </View>
    );
  }

  return (
    <ModalForm unsaved={!!body.trim()}>
      <ModalHeader title={kind === "problem" ? "Report a problem" : "Send feedback"} />
      <ScrollView contentContainerStyle={{ gap: 20, paddingTop: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 8 }}>
          <SectionLabel>What&apos;s it about?</SectionLabel>
          <Card>
            {KINDS.map((k, i) => (
              <View key={k.kind}>
                {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.sep, marginLeft: 16 }} /> : null}
                <PickRow label={k.label} on={kind === k.kind} onPress={() => setKind(k.kind)} />
              </View>
            ))}
          </Card>
        </View>

        <View style={{ gap: 8 }}>
          <FieldLabel>{kind === "problem" ? "What happened?" : "What would you like to tell us?"}</FieldLabel>
          <Field accessibilityLabel={kind === "problem" ? "What happened?" : "What would you like to tell us?"}
            value={body}
            onChangeText={(v) => setBody(v.slice(0, MAX_FEEDBACK_LENGTH))}
            placeholder={kind === "problem" ? "What were you doing, and what went wrong?" : kind ? "Your idea, or what you think of the app" : "A problem, an idea, or what you think of the app"}
            multiline
            maxLength={MAX_FEEDBACK_LENGTH}
            background={t.card}
            footer={
              <Text style={{ alignSelf: "flex-end", paddingBottom: 10, fontSize: 12, color: t.subtle, fontVariant: ["tabular-nums"] }}>
                {body.length} / {MAX_FEEDBACK_LENGTH}
              </Text>
            }
          />
          <Text style={{ paddingHorizontal: 16, fontSize: 13, lineHeight: 18, color: t.subtle }}>
            This goes to the Destiny One team at church, with your app version and phone model to help fix problems.
          </Text>
        </View>

        <Card style={{ flexDirection: "row", gap: 12, padding: 14 }}>
          <Icon name="shield" size={20} color={t.muted} />
          <Text style={{ flex: 1, fontSize: 14, lineHeight: 19, color: t.muted }}>
            Worried about a message or someone&apos;s safety? Use Report on the message, or talk to a leader. If someone is in danger right now, call 999.
          </Text>
        </Card>

        <View style={{ gap: 8 }}>
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 16 }}>
            <Text style={{ flex: 1, fontSize: 17, color: t.text }}>Shake to report a problem</Text>
            <Switch value={shakeOn} onValueChange={shakeToReport.set} trackColor={{ true: ORANGE, false: t.fill2 }} accessibilityLabel="Shake to report a problem" />
          </Card>
          <Text style={{ paddingHorizontal: 16, fontSize: 13, lineHeight: 18, color: t.subtle }}>
            Shake your phone anywhere in the app to come here. It asks first.
          </Text>
        </View>
        <FormError message={error} />
      </ScrollView>
      <PageSheetButtons>
        <PrimaryButton label="Send" onPress={send} busy={busy} disabled={!kind || !body.trim()} />
      </PageSheetButtons>
    </ModalForm>
  );
}
