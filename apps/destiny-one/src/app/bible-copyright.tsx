// The full copyright notice for the Bible version the church uses (Profile →
// About → Bible copyright, or a tap on the line under a verse). Verse cards show the
// start of it on one line: YouVersion asks for the attribution near the verses.

import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ErrorState, FloatingBack, LargeTitle, Lead } from "@/components/ui";
import { usePassage } from "@/lib/bible";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function BibleCopyright() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // A version's notice comes with any of its passages.
  const passage = usePassage("JHN.3.16");

  return (
    <View style={{ flex: 1, backgroundColor: t.grouped }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 56, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 16 }}>
        <LargeTitle>Bible copyright</LargeTitle>
        {passage.isError ? (
          <ErrorState message={errorMessage(passage.error, "Couldn't load the copyright notice.")} onRetry={() => void passage.refetch()} />
        ) : passage.data ? (
          <>
            <Lead>{[passage.data.versionTitle, passage.data.abbreviation && `(${passage.data.abbreviation})`].filter(Boolean).join(" ")}</Lead>
            {passage.data.copyright ? (
              <Text selectable style={{ fontSize: 16, lineHeight: 24, color: t.text }}>
                {passage.data.copyright}
              </Text>
            ) : null}
            <Text style={{ fontSize: 14, lineHeight: 20, color: t.muted }}>Bible text is provided by YouVersion.</Text>
          </>
        ) : null}
      </ScrollView>
      <FloatingBack background={t.grouped} />
    </View>
  );
}
