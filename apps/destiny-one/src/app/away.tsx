// Add a holiday, or any day that isn't a Sunday, to my dates away: a first day
// and a last day, with a warning if I'm already on the rota in between.

import { useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { ClashNote, RowCard } from "@/components/ChurchParts";
import { PageSheetButtons } from "@/components/Sheet";
import { Field, FieldLabel, FormError, ModalForm, ModalHeader, PrimaryButton } from "@/components/ui";
import { api } from "@/lib/api";
import { clashWarning, clashes } from "@/lib/away";
import { plural, dayName } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { keys, useMyServing } from "@/lib/queries";
import { doneWithForm } from "@/lib/unsaved";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

const DAY = 86_400_000;
/** The picker works in the phone's own days. */
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const noon = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);

export default function Away() {
  const t = useTheme();
  const client = useQueryClient();
  const { data } = useMyServing();
  const [today] = useState(() => noon(new Date()));
  const latest = new Date(today.getTime() + 545 * DAY);
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const days = Math.round((to.getTime() - from.getTime()) / DAY) + 1;
  const warning = clashWarning(clashes(data?.dates ?? [], iso(from), iso(to)));

  const start = (d: Date) => {
    // Moving the first day keeps the length of the holiday.
    const next = noon(d);
    setTo(new Date(Math.min(latest.getTime(), next.getTime() + (days - 1) * DAY)));
    setFrom(next);
  };

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api.addAway({ from: iso(from), to: iso(to), note: note.trim() || undefined });
      haptic.success();
      void client.invalidateQueries({ queryKey: keys.myServing });
      doneWithForm();
      router.back();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <ModalForm unsaved={!!note.trim() || days > 1}>
      <ModalHeader title="I'm away" />
      <ScrollView contentContainerStyle={{ gap: 20, paddingTop: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 8 }}>
          <RowCard inset={16}>
            <DayRow label="First day" value={from} min={today} max={latest} onChange={start} />
            <DayRow label="Last day" value={to} min={from} max={latest} onChange={(d) => setTo(noon(d))} />
          </RowCard>
          <Text style={{ paddingHorizontal: 16, fontSize: 13, color: t.subtle }}>{days === 1 ? `All day ${dayName(iso(from))}` : `${plural(days, "day")}, including the first and last`}</Text>
        </View>
        {warning ? <ClashNote text={warning} /> : null}
        <View style={{ gap: 8 }}>
          <FieldLabel optional>Note</FieldLabel>
          <Field accessibilityLabel="Note" value={note} onChangeText={setNote} maxLength={250} placeholder="Holiday" background={t.card} />
          <Text style={{ paddingHorizontal: 16, fontSize: 13, lineHeight: 18, color: t.subtle }}>Saved in ChurchSuite, where the people who plan the rota can see it.</Text>
        </View>
        <FormError message={error} />
      </ScrollView>
      <PageSheetButtons>
        <PrimaryButton label="Save dates away" onPress={() => void save()} busy={busy} />
      </PageSheetButtons>
    </ModalForm>
  );
}

function DayRow({ label, value, min, max, onChange }: { label: string; value: Date; min: Date; max: Date; onChange: (d: Date) => void }) {
  const t = useTheme();
  return (
    <View style={{ minHeight: 54, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8, paddingHorizontal: 16 }}>
      <Text style={{ fontSize: 17, color: t.text }}>{label}</Text>
      {Platform.OS === "ios" ? (
        <DateTimePicker mode="date" display="compact" value={value} minimumDate={min} maximumDate={max} onChange={(_e, d) => d && onChange(d)} accessibilityLabel={label} />
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${dayName(iso(value))}`} onPress={() => DateTimePickerAndroid.open({ value, mode: "date", minimumDate: min, maximumDate: max, onChange: (e, d) => { if (e.type === "set" && d) onChange(d); } })} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 10, backgroundColor: t.fill }}>
          <Text style={{ fontSize: 17, color: t.text }}>{dayName(iso(value), "short")}</Text>
        </Pressable>
      )}
    </View>
  );
}
