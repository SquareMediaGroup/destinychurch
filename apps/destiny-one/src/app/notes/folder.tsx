// Name a new folder for notes, or rename one (?id=). ?note= puts that note in the new folder.

import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { PageSheetButtons } from "@/components/Sheet";
import { Field, ModalForm, ModalHeader, PrimaryButton } from "@/components/ui";
import { haptic } from "@/lib/haptics";
import { addNoteFolder, renameNoteFolder, useNoteFolders } from "@/state/noteFolders";
import { moveNote } from "@/state/notes";
import { useTheme } from "@/theme/tokens";

export default function NoteFolder() {
  const t = useTheme();
  const { id, note } = useLocalSearchParams<{ id?: string; note?: string }>();
  const folder = useNoteFolders().find((f) => f.id === id);
  const [typed, setTyped] = useState<string | null>(null);
  const name = (typed ?? folder?.name ?? "").trim();

  async function save() {
    if (!name) return;
    if (id) await renameNoteFolder(id, name);
    else {
      const made = await addNoteFolder(name);
      if (note) await moveNote(note, made);
    }
    haptic.success();
    router.back();
  }

  return (
    <ModalForm>
      <ModalHeader title={id ? "Rename folder" : "New folder"} />
      <Field
        value={typed ?? folder?.name ?? ""}
        onChangeText={setTyped}
        placeholder="Name"
        accessibilityLabel="Folder name"
        background={t.card}
        autoFocus
        maxLength={40}
        returnKeyType="done"
        onSubmitEditing={() => void save()}
        containerStyle={{ marginTop: 6 }}
      />
      <PageSheetButtons>
        <PrimaryButton label={id ? "Save" : "Add folder"} onPress={() => void save()} disabled={!name} />
      </PageSheetButtons>
    </ModalForm>
  );
}
