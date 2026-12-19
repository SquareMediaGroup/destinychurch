// Which Bible you read in: the church's, or another English one.

import { Fragment } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, ErrorState, FloatingBack, LargeTitle, Separator, SettingsRow } from "@/components/ui";
import { api } from "@/lib/api";
import { bibleReading, useBibleReading } from "@/state/bible";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function BibleVersion() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { version } = useBibleReading();
  const versions = useQuery({ queryKey: ["bibleVersions"], queryFn: () => api.bibleVersions(), staleTime: 86_400_000, retry: 1 });
  const pick = (id: number) => {
    bibleReading.setVersion(id);
    router.back();
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <LargeTitle>Version</LargeTitle>
        <Card>
          <SettingsRow label="The church's choice" value={version === 0 ? "Selected" : undefined} chevron={false} onPress={() => pick(0)} />
          {versions.data?.map((v) => (
            <Fragment key={v.id}>
              <Separator inset={16} />
              <SettingsRow label={`${v.abbreviation}  ${v.title}`} value={version === v.id ? "Selected" : undefined} chevron={false} onPress={() => pick(v.id)} />
            </Fragment>
          ))}
        </Card>
        {versions.isPending ? <ActivityIndicator color={t.text} /> : null}
        {versions.isError ? <ErrorState message={errorMessage(versions.error, "Couldn't load the versions.")} onRetry={() => void versions.refetch()} /> : null}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
