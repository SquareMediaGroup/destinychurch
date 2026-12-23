// Every team's checklists, from the Church tab's "Open a different checklist"
// (when someone's on the rota but serving somewhere else today). Same list as
// the Church tab shows to people who aren't on the rota (components/Serving.tsx).

import { RefreshControl, ScrollView, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TeamList, londonToday } from "@/components/Serving";
import { ErrorState, FloatingBack, LargeTitle, SkeletonRows } from "@/components/ui";
import { useServing } from "@/lib/queries";
import { errorMessage } from "@/state/session";
import { ORANGE, useTheme } from "@/theme/tokens";
import { usePullRefresh } from "@/lib/usePullRefresh";

export default function Checklists() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { data, error, refetch } = useServing();
  const pull = usePullRefresh(refetch);
  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: t.grouped }}
        contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 14 }}
        refreshControl={<RefreshControl {...pull} tintColor={ORANGE} />}
      >
        <LargeTitle style={{ paddingHorizontal: 4 }}>Team checklists</LargeTitle>
        <Text style={{ paddingHorizontal: 4, fontSize: 15, lineHeight: 21, color: t.muted }}>Pick your team, then your role. Ticks are kept on your phone until you send.</Text>
        {data ? (
          <TeamList teams={data.teams} date={londonToday()} startOpen={data.teams[0]?.slug ?? null} />
        ) : error ? (
          <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
        ) : (
          <SkeletonRows count={3} avatar={0} />
        )}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </>
  );
}
