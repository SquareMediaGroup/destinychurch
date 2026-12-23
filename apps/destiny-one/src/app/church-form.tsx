// Messages with no ChurchSuite form of their own: contact the office, and a
// course with no date open yet. Your name and email come from your profile, and
// it goes to the church office by email (POST /one/requests). Nothing is stored.
// Baptism, prayer, serving and the rest open ChurchSuite (lib/churchForms.ts).

import { useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { D1_REQUEST_KINDS, MAX_REQUEST_LENGTH, type D1RequestKind } from "@destiny/shared";
import { IconRow, RowCard } from "@/components/ChurchParts";
import { Icon } from "@/components/Icon";
import { PageSheetButtons, usePageSheetPadding } from "@/components/Sheet";
import { Card, Field, FieldLabel, FormError, Lead, ModalForm, ModalHeader, PrimaryButton, SecondaryButton } from "@/components/ui";
import { api } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { useChurchInfo } from "@/lib/queries";
import { doneWithForm } from "@/lib/unsaved";
import { errorMessage, useSession } from "@/state/session";
import { useTheme } from "@/theme/tokens";

interface Copy {
  title: string;
  heading: string;
  lead: string;
  ask: string;
  /** Can't be sent empty. */
  needed?: boolean;
}

const FORMS: Record<D1RequestKind, Copy> = {
  course: { title: "Join a course", heading: "Join a course", lead: "Tell us you're interested and we'll let you know when the next one starts.", ask: "Anything you'd like us to know?" },
  contact: { title: "Contact us", heading: "The church office", lead: "Send us a message, or call.", ask: "Your message", needed: true },
};

export default function ChurchForm() {
  const t = useTheme();
  const padding = usePageSheetPadding();
  const params = useLocalSearchParams<{ kind?: string; about?: string }>();
  const kind: D1RequestKind = D1_REQUEST_KINDS.find((k) => k === params.kind) ?? "contact";
  const copy = FORMS[kind];
  const { me, email } = useSession();
  const info = useChurchInfo().data;
  const about = params.about ?? "";
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await api.sendRequest({ kind, about: about || undefined, message: message.trim() || undefined });
      haptic.success();
      doneWithForm();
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
          <Text accessibilityRole="header" style={{ fontSize: 28, fontWeight: "700", color: t.text }}>Sent</Text>
          <Lead style={{ textAlign: "center", maxWidth: 300 }}>Someone from the church will be in touch.</Lead>
        </View>
        <PageSheetButtons>
          <SecondaryButton label="Done" onPress={() => router.back()} style={{ backgroundColor: t.card }} />
        </PageSheetButtons>
      </View>
    );
  }

  return (
    <ModalForm unsaved={!!message.trim()}>
      <ModalHeader title={copy.title} />
      <ScrollView contentContainerStyle={{ gap: 20, paddingTop: 14, paddingBottom: 10 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 6, paddingHorizontal: 4 }}>
          <Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: "700", color: t.text }}>{copy.heading}</Text>
          <Lead>{copy.lead}</Lead>
        </View>

        {kind === "contact" && info ? (
          <RowCard>
            <IconRow icon="phone" title={info.phone} body="Call the office" onPress={() => void Linking.openURL(`tel:${info.phone.replace(/\s/g, "")}`).catch(() => undefined)} />
            <IconRow icon="mail" title={info.email} body="Email" onPress={() => void Linking.openURL(`mailto:${info.email}`).catch(() => undefined)} />
          </RowCard>
        ) : null}

        {about ? (
          <Card style={{ padding: 16 }}>
            <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{about}</Text>
          </Card>
        ) : null}

        <View style={{ gap: 8 }}>
          <Card style={{ paddingHorizontal: 16 }}>
            <Row label="Name" value={me?.displayName ?? ""} />
            <View style={{ height: 0.5, backgroundColor: t.sep }} />
            <Row label="Email" value={email ?? ""} />
          </Card>
          <Text style={{ paddingHorizontal: 16, fontSize: 13, color: t.subtle }}>Filled in from your profile.</Text>
        </View>

        <View style={{ gap: 8 }}>
          <FieldLabel optional={!copy.needed}>{copy.ask}</FieldLabel>
          <Field accessibilityLabel={copy.ask} value={message} onChangeText={(v) => setMessage(v.slice(0, MAX_REQUEST_LENGTH))} multiline maxLength={MAX_REQUEST_LENGTH} background={t.card} />
        </View>
        <FormError message={error} />
      </ScrollView>
      <PageSheetButtons>
        <PrimaryButton label="Send" onPress={() => void send()} busy={busy} disabled={!!copy.needed && !message.trim()} />
      </PageSheetButtons>
    </ModalForm>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const t = useTheme();
  return (
    <View accessible style={{ minHeight: 50, flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 10 }}>
      <Text style={{ fontSize: 17, color: t.text }}>{label}</Text>
      <Text style={{ flex: 1, textAlign: "right", fontSize: 17, color: t.muted }}>{value}</Text>
    </View>
  );
}
