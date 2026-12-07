// A1 Welcome — first launch and after sign-out. No phone option, by design.
//
// Once the server has ChurchSuite set up (GET /config → signIn.churchSuite),
// "Sign in with ChurchSuite" is the way in for members, children included;
// "New to Destiny Church?" is for people with no ChurchSuite login yet; and
// email is only for church staff who use Destiny Admin (Kai, 2026-12-04).
// Until then it's email for everyone, as before: the ChurchSuite button never
// shows as a "coming soon" placeholder (App Review, decided 2026-09-28).

import { useEffect } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { SvgXml } from "react-native-svg";
import { AuthScreen } from "@/components/AuthScreen";
import { LOGO_XML } from "@/components/logoXml";
import { FormError, Lead, PrimaryButton, SecondaryButton, TextButton } from "@/components/ui";
import { useChurchSuiteSignIn, useSignInOptions } from "@/lib/signInOptions";
import { cancelAdd } from "@/lib/accounts";
import { useSession } from "@/state/session";
import { useTheme } from "@/theme/tokens";

export default function Welcome() {
  const t = useTheme();
  const { accounts } = useSession();
  const options = useSignInOptions();
  const churchSuite = useChurchSuiteSignIn();

  // A plain sign-in from here, never a half-finished "Add account".
  useEffect(() => {
    void cancelAdd();
  }, []);

  return (
    <AuthScreen
      footer={
        <>
          {options.churchSuite ? (
            <>
              <FormError message={churchSuite.error} />
              <PrimaryButton label="Sign in with ChurchSuite" onPress={() => void churchSuite.start()} busy={churchSuite.busy} />
              <SecondaryButton label="New to Destiny Church?" onPress={() => router.push("/join")} />
              <TextButton
                label={options.emailFor === "admins" ? "Church staff: sign in with email" : "Sign in with email"}
                onPress={() => router.push("/email")}
                style={{ alignSelf: "center", paddingVertical: 8 }}
              />
            </>
          ) : (
            <PrimaryButton label="Continue with email" onPress={() => router.push("/email")} />
          )}
          {accounts.length > 0 ? <TextButton label="Use another account on this phone" onPress={() => router.push("/accounts")} style={{ alignSelf: "center", paddingVertical: 8 }} /> : null}
        </>
      }
    >
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 22 }}>
        <View style={[{ width: 108, height: 108, borderRadius: 26, backgroundColor: t.card, alignItems: "center", justifyContent: "center", borderWidth: 0.5, borderColor: t.glassLine }, t.shadow]}>
          <SvgXml xml={LOGO_XML} width={84} height={84} accessibilityLabel="Destiny Church" />
        </View>
        <View style={{ alignItems: "center", gap: 10 }}>
          <Text style={{ fontSize: 34, fontWeight: "700", letterSpacing: 0.3, color: t.text }}>Destiny One</Text>
          <Lead style={{ textAlign: "center", maxWidth: 290 }}>Group chat for the teams and communities of Destiny Church.</Lead>
        </View>
      </View>
    </AuthScreen>
  );
}
