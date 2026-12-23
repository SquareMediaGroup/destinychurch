// Finish and send a serving-team checklist (design B3): what wasn't ticked,
// who served with you (filled in from today's ChurchSuite rota), any numbers
// the checklist asks for (attendance, guest packs...), and how it went. Sent
// to the server, which saves it and emails the team's leaders. Then a thank-you.
//
// Params: slug, date.

import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import type { D1ChecklistSubmitResult } from "@destiny/shared";
import { Icon } from "@/components/Icon";
import { londonToday } from "@/components/Serving";
import { PageSheetButtons } from "@/components/Sheet";
import { Card, Field, FieldLabel, FormError, Lead, ModalForm, ModalHeader, PrimaryButton, SecondaryButton, SectionLabel } from "@/components/ui";
import { api } from "@/lib/api";
import { haptic } from "@/lib/haptics";
import { queryClient } from "@/lib/queryClient";
import { keys, useChecklist } from "@/lib/queries";
import { checklistProgress, useChecklistProgress } from "@/state/checklistProgress";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

const MAX_ANSWER = 2000;

export default function FinishChecklist() {
  const t = useTheme();
  const params = useLocalSearchParams<{ slug: string; date?: string }>();
  const slug = params.slug ?? "";
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : londonToday();
  const { data } = useChecklist(slug, date);
  const progress = useChecklistProgress(slug, date);
  const [adding, setAdding] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<D1ChecklistSubmitResult | null>(null);

  const notDone = useMemo(() => {
    const done = new Set(progress.done);
    return (data?.phases ?? []).flatMap((p) => p.items.filter((i) => !done.has(i)));
  }, [data, progress.done]);
  const servedWith = progress.servedWith ?? data?.servingWith ?? [];
  const counts = data?.counts ?? [];
  const countsMissing = counts.some((c) => !/^\d+$/.test((progress.counts[c] ?? "").trim()));
  const update = (change: Parameters<typeof checklistProgress.update>[2]) => checklistProgress.update(slug, date, change);

  function addPerson() {
    const name = adding.trim().slice(0, 80);
    if (!name) return;
    if (!servedWith.includes(name)) update({ servedWith: [...servedWith, name] });
    setAdding("");
  }

  async function send() {
    if (!data) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.submitChecklist(slug, {
        serviceDate: date,
        done: progress.done,
        counts: Object.fromEntries(counts.map((c) => [c, Number(progress.counts[c])])),
        wentWell: progress.wentWell.trim() || undefined,
        notWell: progress.notWell.trim() || undefined,
        improvements: progress.improvements.trim() || undefined,
        servedWith,
      });
      haptic.success();
      setSent(result);
      void checklistProgress.clear(slug, date);
      void queryClient.invalidateQueries({ queryKey: keys.serving });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <ModalForm>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16 }}>
          <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: t.accentSoft, alignItems: "center", justifyContent: "center" }}>
            <Icon name="check" size={36} color={t.tint} strokeWidth={2.2} />
          </View>
          <Text accessibilityRole="header" style={{ fontSize: 28, fontWeight: "700", color: t.text }}>
            Thanks for serving
          </Text>
          <Lead style={{ textAlign: "center", maxWidth: 300 }}>
            {sent.emailedTo > 0 ? `Your ${data?.name ?? ""} checklist went to the ${data?.teamName ?? "team"} leaders.` : "Your checklist was sent to the church team."}
          </Lead>
          <Text style={{ fontSize: 15, color: t.muted }}>{`${sent.done} of ${sent.total} done`}</Text>
        </View>
        <PageSheetButtons>
          <SecondaryButton label="Done" onPress={() => router.dismissTo("/church")} style={{ backgroundColor: t.card }} />
        </PageSheetButtons>
      </ModalForm>
    );
  }

  return (
    <ModalForm>
      <ModalHeader title="Finish and send" icon="back" />
      <ScrollView contentContainerStyle={{ gap: 20, paddingTop: 10, paddingBottom: 16 }} keyboardShouldPersistTaps="handled">
        {data ? (
          <Text style={{ paddingHorizontal: 4, fontSize: 15, color: t.muted }}>{`${data.name}, ${data.teamName}`}</Text>
        ) : null}

        {notDone.length ? (
          <View style={{ backgroundColor: t.accentSoft, borderRadius: 18, padding: 16, gap: 8 }}>
            <Text style={{ fontSize: 15, fontWeight: "700", color: t.text }}>{notDone.length === 1 ? "1 not ticked" : `${notDone.length} not ticked`}</Text>
            {notDone.slice(0, 8).map((item) => (
              <Text key={item} style={{ fontSize: 15, lineHeight: 21, color: t.text }}>
                {item}
              </Text>
            ))}
            {notDone.length > 8 ? <Text style={{ fontSize: 15, color: t.text }}>{`and ${notDone.length - 8} more`}</Text> : null}
            <Text style={{ fontSize: 13, lineHeight: 18, color: t.muted }}>These are listed for the leaders. You can still go back and tick them.</Text>
          </View>
        ) : data ? (
          <Card style={{ padding: 16 }}>
            <Text style={{ fontSize: 15, color: t.text }}>Every task is ticked.</Text>
          </Card>
        ) : null}

        <View style={{ gap: 8 }}>
          <SectionLabel>Serving with you</SectionLabel>
          <Card style={{ padding: 14, gap: 12 }}>
            {servedWith.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {servedWith.map((name) => (
                  <Pressable
                    key={name}
                    onPress={() => update({ servedWith: servedWith.filter((n) => n !== name) })}
                    accessibilityRole="button"
                    accessibilityLabel={`${name}. Tap to take off`}
                    style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: t.btn, flexDirection: "row", alignItems: "center", gap: 6 }}
                  >
                    <Text style={{ fontSize: 15, color: t.onBtn }}>{name}</Text>
                    <Icon name="close" size={12} color={t.onBtn} strokeWidth={2.4} />
                  </Pressable>
                ))}
              </View>
            ) : null}
            <Field accessibilityLabel="Add someone" value={adding} onChangeText={setAdding} onSubmitEditing={addPerson} placeholder="Add someone" returnKeyType="done" autoCapitalize="words" maxLength={80} />
          </Card>
          <Text style={{ paddingHorizontal: 16, fontSize: 13, lineHeight: 18, color: t.subtle }}>
            {data?.servingWith.length ? "Filled in from the rota. Tap a name to take it off." : "Add the people who served with you."}
          </Text>
        </View>

        {counts.length ? (
          <View style={{ gap: 8 }}>
            <SectionLabel>Numbers</SectionLabel>
            {counts.map((label) => (
              <View key={label} style={{ gap: 6 }}>
                <FieldLabel>{label}</FieldLabel>
                <Field
                  value={progress.counts[label] ?? ""}
                  onChangeText={(v) => update((p) => ({ counts: { ...p.counts, [label]: v.replace(/[^0-9]/g, "").slice(0, 6) } }))}
                  keyboardType="number-pad"
                  placeholder="0"
                  background={t.card}
                  accessibilityLabel={label}
                />
              </View>
            ))}
          </View>
        ) : null}

        <View style={{ gap: 8 }}>
          <SectionLabel>How did it go?</SectionLabel>
          <FieldLabel>What went well today?</FieldLabel>
          <Field accessibilityLabel="What went well today?" value={progress.wentWell} onChangeText={(v) => update({ wentWell: v.slice(0, MAX_ANSWER) })} multiline maxLength={MAX_ANSWER} placeholder="A sentence or two" background={t.card} />
          <FieldLabel>What didn&apos;t go so well?</FieldLabel>
          <Field accessibilityLabel="What didn't go so well?" value={progress.notWell} onChangeText={(v) => update({ notWell: v.slice(0, MAX_ANSWER) })} multiline maxLength={MAX_ANSWER} placeholder="A sentence or two" background={t.card} />
          <FieldLabel optional>Repairs or checklist changes</FieldLabel>
          <Field accessibilityLabel="Repairs or checklist changes" value={progress.improvements} onChangeText={(v) => update({ improvements: v.slice(0, MAX_ANSWER) })} multiline maxLength={MAX_ANSWER} placeholder="Anything to fix this week" background={t.card} />
        </View>
        <FormError message={error} />
      </ScrollView>
      <PageSheetButtons>
        <PrimaryButton label={data ? `Send to ${data.teamName} leaders` : "Send"} onPress={send} busy={busy} disabled={!data || countsMissing} />
      </PageSheetButtons>
    </ModalForm>
  );
}
