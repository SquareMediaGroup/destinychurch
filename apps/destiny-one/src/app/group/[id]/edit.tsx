// C4 Edit / archive group (leaders and group admins).

import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { PageSheetButtons } from "@/components/Sheet";
import { Bone, Card, CardButton, ConfirmDialog, Field, FieldLabel, FormError, ModalHeader, ModalForm, PrimaryButton, SettingsRow, SkeletonGroup } from "@/components/ui";
import { api } from "@/lib/api";
import { removeGroupLocally, setGroup, updateGroupSummary, useGroup } from "@/lib/queries";
import { linkPick, sameLink, useLinkPick } from "@/state/linkPick";
import { errorMessage } from "@/state/session";
import { queryClient } from "@/lib/queryClient";
import { doneWithForm } from "@/lib/unsaved";
import { useTheme } from "@/theme/tokens";

export default function EditGroup() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const groupQuery = useGroup(id);
  const group = groupQuery.data ?? null;
  const [name, setName] = useState("");
  const link = useLinkPick();
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fill the form once, from the cached group (or the fetch, if not cached).
  const filled = useRef(false);
  useEffect(() => {
    if (group && !filled.current) {
      filled.current = true;
      setName(group.name);
      linkPick.set(group.link ?? null);
      setDescription(group.description ?? "");
    }
  }, [group]);
  // A failed load shows until the group arrives; save errors take priority.
  const shownError = error ?? (groupQuery.error && !group ? errorMessage(groupQuery.error) : null);

  async function save(archived?: boolean) {
    setBusy(true);
    setError(null);
    try {
      const updated = await api.updateGroup(id, archived ? { archived: true } : { name: name.trim(), ...(sameLink(link, group?.link) ? null : { link }), description: description.trim() || null });
      if (archived) {
        doneWithForm();
        router.dismissTo("/chats");
        removeGroupLocally(id);
        return;
      }
      setGroup(updated);
      updateGroupSummary(id, (g) => ({ ...g, name: updated.name, department: updated.department, link: updated.link }));
      void queryClient.invalidateQueries({ queryKey: ["connectGroup"] });
      doneWithForm();
      router.back();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      setArchiving(false);
    }
  }

  return (
    <ModalForm unsaved={!!group && (name !== group.name || !sameLink(link, group.link) || description !== (group.description ?? ""))}>
      <ModalHeader title="Edit group" icon="back" />
      {!group && !shownError ? (
        <SkeletonGroup label="Loading group" style={{ gap: 20, paddingTop: 14, flex: 1 }}>
          {[52, 52, 80].map((h, i) => (
            <View key={i} style={{ gap: 8 }}>
              <Bone width={90} height={12} style={{ marginLeft: 4 }} />
              <Bone height={h} radius={16} style={{ backgroundColor: t.card }} />
            </View>
          ))}
        </SkeletonGroup>
      ) : (
        <ScrollView contentContainerStyle={{ gap: 20, paddingTop: 14 }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 8 }}>
            <FieldLabel>Name</FieldLabel>
            <Field accessibilityLabel="Name" value={name} onChangeText={setName} background={t.card} />
          </View>
          <View style={{ gap: 8 }}>
            <FieldLabel optional>Linked to</FieldLabel>
            <Card>
              <SettingsRow label={link?.kind === "connect" ? "Connect Group" : link ? "Ministry" : "Ministry or Connect Group"} value={link?.name ?? "Nothing"} onPress={() => router.push(`/group/${id}/link`)} />
            </Card>
          </View>
          <View style={{ gap: 8 }}>
            <FieldLabel optional>Description</FieldLabel>
            <Field accessibilityLabel="Description" value={description} onChangeText={setDescription} placeholder="What's this group for?" multiline background={t.card} />
          </View>
          <FormError message={shownError} />
          {group ? <CardButton label="Archive group" onPress={() => setArchiving(true)} /> : null}
        </ScrollView>
      )}
      <PageSheetButtons>
        <PrimaryButton label="Save" onPress={() => save()} busy={busy && !archiving} disabled={!group || !name.trim()} />
      </PageSheetButtons>
      <ConfirmDialog
        visible={archiving}
        title="Archive this group?"
        body="Hides it for everyone. Messages are kept for a while in case they're needed."
        confirmLabel="Archive"
        onCancel={() => setArchiving(false)}
        onConfirm={() => save(true)}
      />
    </ModalForm>
  );
}
