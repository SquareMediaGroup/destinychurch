// What a chat is for: a Connect Group, a ministry (Production, Worship), or
// neither. Opened from New group and Edit group; nothing is saved until they are.

import { Fragment, type ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import type { D1GroupLink } from "@destiny/shared";
import { Card, ErrorState, ModalForm, ModalHeader, PickRow, SectionLabel, Separator, SkeletonRows } from "@/components/ui";
import { useConnectGroups, useMinistries } from "@/lib/queries";
import { linkPick, sameLink, useLinkPick } from "@/state/linkPick";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function LinkPicker() {
  const picked = useLinkPick();
  const ministries = useMinistries();
  const connect = useConnectGroups();

  function choose(link: D1GroupLink | null) {
    linkPick.set(link);
    router.back();
  }

  return (
    <ModalForm>
      <ModalHeader title="Linked to" icon="back" />
      <ScrollView contentContainerStyle={{ gap: 20, paddingTop: 14, paddingBottom: 24 }}>
        <Card>
          <PickRow label="Nothing" on={picked === null} onPress={() => choose(null)} />
        </Card>
        <Options
          title="Ministries"
          links={ministries.data?.map((m) => ({ kind: "ministry" as const, id: m.id, name: m.name }))}
          picked={picked}
          onPick={choose}
          failed={ministries.error ? <ErrorState message={errorMessage(ministries.error)} onRetry={() => void ministries.refetch()} /> : null}
        />
        <Options
          title="Connect Groups"
          note="People in the Connect Group on ChurchSuite can join this chat themselves. Under-18s only if the safeguarding team has marked it suitable for them."
          links={connect.data && [...connect.data.groups].sort((a, b) => a.name.localeCompare(b.name)).map((g) => ({ kind: "connect" as const, id: g.id, name: g.name }))}
          picked={picked}
          onPick={choose}
          failed={connect.error ? <ErrorState message={errorMessage(connect.error)} onRetry={() => void connect.refetch()} /> : null}
        />
      </ScrollView>
    </ModalForm>
  );
}

function Options({ title, note, links, picked, onPick, failed }: { title: string; note?: string; links: D1GroupLink[] | undefined; picked: D1GroupLink | null; onPick: (l: D1GroupLink) => void; failed: ReactNode }) {
  const t = useTheme();
  if (links?.length === 0) return null;
  return (
    <View style={{ gap: 8 }}>
      <SectionLabel>{title}</SectionLabel>
      {links ? (
        <Card>
          {links.map((l, i) => (
            <Fragment key={l.id}>
              {i > 0 ? <Separator inset={16} /> : null}
              <PickRow label={l.name} on={sameLink(l, picked)} onPress={() => onPick(l)} />
            </Fragment>
          ))}
        </Card>
      ) : (
        (failed ?? <SkeletonRows count={3} avatar={0} />)
      )}
      {note && links ? <Text style={{ paddingHorizontal: 16, fontSize: 13, lineHeight: 18, color: t.subtle }}>{note}</Text> : null}
    </View>
  );
}
