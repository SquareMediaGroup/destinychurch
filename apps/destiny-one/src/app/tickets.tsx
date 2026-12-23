// An event's tickets: what there is, what it costs and how many are left. The
// buying happens on ChurchSuite's own page, opened inside the app: its API has
// no way to take a payment, and that page asks how many and who for itself, so
// asking here first would only mean answering twice.

import { Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import type { D1EventTicket } from "@destiny/shared";
import { ChurchPage, Pill, RowCard } from "@/components/ChurchParts";
import { ErrorState, SkeletonRows } from "@/components/ui";
import { eventDay, price, shortDay } from "@/lib/format";
import { useEventTickets, useEvents } from "@/lib/queries";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

const FEW = 20;

function line(x: D1EventTicket): string {
  return [
    x.remaining === 0 ? "Sold out" : x.remaining !== null && x.remaining <= FEW ? `${x.remaining} left` : null,
    x.payOnArrival && x.price ? "Pay on arrival" : null,
    x.closesAt ? `Until ${shortDay(x.closesAt)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export default function Tickets() {
  const t = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const event = useEvents().data?.find((e) => e.slug === slug);
  const { data, error, refetch } = useEventTickets(slug);
  const url = data?.url;
  const paid = data?.tickets.some((x) => x.price && !x.payOnArrival);

  const buy = () => {
    if (!url) return;
    void WebBrowser.openBrowserAsync(url)
      .then(() => refetch())
      .then((r) => {
        if (r.data?.signedUp && router.canGoBack()) router.back();
      });
  };

  return (
    <ChurchPage
      title="Tickets"
      lead={event ? `${event.name}, ${eventDay(event.startsAt, true)}` : undefined}
      refresh={() => refetch()}
      footer={
        url && data.tickets.some((x) => x.remaining !== 0) ? (
          <View style={{ gap: 10 }}>
            <Text style={{ textAlign: "center", fontSize: 14, lineHeight: 19, color: t.muted }}>{`You'll choose how many${paid ? " and pay" : ""} on ChurchSuite's own page, inside the app.`}</Text>
            <Pill tone="orange" label="Continue" onPress={buy} />
          </View>
        ) : undefined
      }
    >
      {data ? (
        <RowCard inset={16}>
          {data.tickets.map((x) => (
            <View key={x.id} accessible style={{ flexDirection: "row", gap: 14, padding: 16, opacity: x.remaining === 0 ? 0.55 : 1 }}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={{ fontSize: 17, fontWeight: "600", color: t.text }}>{x.name}</Text>
                {x.description ? <Text style={{ fontSize: 14, lineHeight: 19, color: t.muted }}>{x.description}</Text> : null}
                {line(x) ? <Text style={{ fontSize: 14, color: t.muted }}>{line(x)}</Text> : null}
              </View>
              <Text style={{ fontSize: 17, fontWeight: "700", color: t.text }}>{price(x.price)}</Text>
            </View>
          ))}
        </RowCard>
      ) : error ? (
        <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : (
        <SkeletonRows count={3} avatar={0} />
      )}
    </ChurchPage>
  );
}
