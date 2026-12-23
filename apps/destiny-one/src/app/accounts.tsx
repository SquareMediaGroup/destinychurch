// Accounts — switch between the accounts signed in on this device, add
// another, or sign one out. Opened from Settings, or by holding the Settings
// tab. Switching asks for Face ID / passcode first (accounts.confirmOwner).

import { useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { Icon } from "@/components/Icon";
import { Avatar, Card, Separator } from "@/components/ui";
import { AddAccountChoices } from "@/components/AddAccountSheet";
import { SHEET_CARD_RADIUS, SheetBody } from "@/components/Sheet";
import { confirmOwner, type Account } from "@/lib/accounts";
import { useSignInOptions } from "@/lib/signInOptions";
import { errorMessage, useSession } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function Accounts() {
  const t = useTheme();
  const { accounts, activeSlot, session, switchTo, removeAccount } = useSession();
  const options = useSignInOptions();
  const [opening, setOpening] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  async function open(account: Account) {
    if (account.slot === activeSlot && session) {
      router.back();
      return;
    }
    if (opening) return;
    // Listed, but its sign-in isn't on this phone: there's nothing to switch to, so sign in again.
    if (account.slot === activeSlot) {
      router.dismissAll();
      // With ChurchSuite on, Welcome underneath offers both ways in.
      if (!options.churchSuite) router.push("/email");
      return;
    }
    if (!(await confirmOwner(account.displayName, account.slot))) return;
    setOpening(account.slot);
    try {
      await switchTo(account.slot, { announce: true });
      router.dismissAll();
      router.replace("/");
    } catch (err) {
      Alert.alert("Couldn't switch account", errorMessage(err));
    } finally {
      setOpening(null);
    }
  }

  function remove(account: Account) {
    if (account.slot === activeSlot && session) return;
    const signedOut = account.slot === activeSlot;
    Alert.alert(signedOut ? `Remove ${account.displayName}?` : `Sign out of ${account.displayName}?`, "You can add this account again at any time.", [
      { text: "Cancel", style: "cancel" },
      { text: signedOut ? "Remove" : "Sign out", style: "destructive", onPress: () => void removeAccount(account.slot).then(() => accounts.length === 1 && router.back()) },
    ]);
  }

  return (
    <SheetBody>
      <Text style={{ textAlign: "center", fontSize: 17, fontWeight: "600", color: t.text, marginBottom: 6 }}>Accounts</Text>

      <Card style={{ borderRadius: SHEET_CARD_RADIUS }}>
        {accounts.map((account, i) => {
          const current = account.slot === activeSlot && !!session;
          const signedOut = account.slot === activeSlot && !session;
          return (
            <View key={account.slot}>
              {i > 0 ? <Separator inset={74} /> : null}
              <View style={{ flexDirection: "row" }}>
              <Pressable
                onPress={() => void open(account)}
                onLongPress={current ? undefined : () => remove(account)}
                accessibilityRole="button"
                accessibilityState={{ selected: current }}
                accessibilityLabel={current ? `${account.displayName}, current account` : signedOut ? `Sign in again to ${account.displayName}` : `Switch to ${account.displayName}`}
                style={({ pressed }) => [{ flex: 1, flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: pressed ? t.fill : "transparent" }]}
              >
                <Avatar name={account.displayName} uri={account.avatarUrl} size={44} />
                <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: current ? "600" : "400", color: t.text }}>
                    {account.displayName}
                  </Text>
                  {signedOut || account.email ? (
                    <Text numberOfLines={1} style={{ fontSize: 14, color: t.muted }}>
                      {signedOut ? "Signed out. Tap to sign in" : account.email}
                    </Text>
                  ) : null}
                </View>
                {opening === account.slot ? (
                  <ActivityIndicator color={t.tint} />
                ) : current ? (
                  <Icon name="check" size={20} color={t.tint} strokeWidth={2.4} />
                ) : null}
              </Pressable>
              {current ? null : (
                <Pressable accessibilityRole="button" accessibilityLabel={`${signedOut ? "Remove" : "Sign out of"} ${account.displayName}`} onPress={() => remove(account)} hitSlop={8} style={{ alignSelf: "center", paddingVertical: 10, paddingHorizontal: 16 }}>
                  <Text style={{ fontSize: 15, color: t.tint }}>{signedOut ? "Remove" : "Sign out"}</Text>
                </Pressable>
              )}
              </View>
            </View>
          );
        })}
        {accounts.length > 0 ? <Separator inset={74} /> : null}
        <Pressable
          onPress={() => setAdding((v) => !v)}
          accessibilityRole="button"
          style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: pressed ? t.fill : "transparent" }]}
        >
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.fill, alignItems: "center", justifyContent: "center" }}>
            <Icon name="plus" size={20} color={t.tint} strokeWidth={2.2} />
          </View>
          <Text style={{ flex: 1, fontSize: 17, color: t.tint }}>Add account</Text>
        </Pressable>
      </Card>

      {adding ? <AddAccountChoices /> : null}

      <Text style={{ paddingHorizontal: 16, fontSize: 13, lineHeight: 18, color: t.muted }}>
        Switching asks you to unlock your phone. Notifications come to the account you&apos;re using.
      </Text>
    </SheetBody>
  );
}
