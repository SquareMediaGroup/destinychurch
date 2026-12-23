// Launch gate: waits for the stored session, then sends the member wherever
// the server says they belong (routeFor).

import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";
import { OUTAGE_MESSAGE } from "@destiny/shared";
import { ErrorState } from "@/components/ui";
import { routeFor, useSession } from "@/state/session";
import { useTabAtLaunch } from "@/state/lastTab";
import { ORANGE, useTheme } from "@/theme/tokens";

export default function Index() {
  const { ready, session, me, refreshMe, outage } = useSession();
  const [retrying, setRetrying] = useState(false);
  const t = useTheme();
  const tab = useTabAtLaunch();

  if (ready && session && !me && !retrying) {
    // Signed in, but the server couldn't be reached.
    return (
      <View style={{ flex: 1, justifyContent: "center", backgroundColor: t.bg }}>
        <ErrorState
          message={outage ? OUTAGE_MESSAGE : "Couldn't reach Destiny One. Check your connection and try again."}
          onRetry={() => {
            setRetrying(true);
            void refreshMe().finally(() => setRetrying(false));
          }}
        />
      </View>
    );
  }
  if (!ready || (session && !me) || !tab) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: t.bg }}>
        <ActivityIndicator color={ORANGE} />
      </View>
    );
  }
  const to = session ? routeFor(me) : "/welcome";
  return <Redirect href={to === "/chats" ? `/${tab}` : to} />;
}
