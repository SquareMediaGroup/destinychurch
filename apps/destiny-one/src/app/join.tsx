// A3 New to Destiny Church? — for someone with no My ChurchSuite login yet.
//
// Destiny One signs members in with ChurchSuite. The server adds them to the
// church's welcome flow in ChurchSuite (POST /auth/join), which emails them an
// invite to set up their login. Then they come back and sign in with
// ChurchSuite. Where the server hasn't got the welcome flow set up, this
// screen opens the church's "I'm New" form instead.
//
// The answer is the same whether or not the church already knows the email.

import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { MIN_AGE, UNDER_MINIMUM_AGE_MESSAGE, isUnderMinimumAge, todayInLondon } from "@destiny/shared";
import { AuthScreen } from "@/components/AuthScreen";
import { Field, FieldLabel, FormError, LargeTitle, Lead, PrimaryButton, SecondaryButton } from "@/components/ui";
import { api } from "@/lib/api";
import { maskDob, parseDob } from "@/lib/dob";
import { haptic } from "@/lib/haptics";
import { useSignInOptions } from "@/lib/signInOptions";
import { errorMessage } from "@/state/session";
import { useTheme } from "@/theme/tokens";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Join() {
  const t = useTheme();
  const options = useSignInOptions();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [dob, setDob] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function send() {
    if (!firstName.trim() || !lastName.trim()) return setError("Please enter your first and last name.");
    if (!EMAIL.test(email.trim())) return setError("That doesn't look like an email address.");
    const dateOfBirth = parseDob(dob);
    if (!dateOfBirth) return setError("Please enter your date of birth as DD / MM / YYYY.");
    if (isUnderMinimumAge(dateOfBirth, todayInLondon())) return setError(UNDER_MINIMUM_AGE_MESSAGE);

    setBusy(true);
    setError(null);
    try {
      const result = await api.join({ firstName: firstName.trim(), lastName: lastName.trim(), email: email.trim().toLowerCase(), dateOfBirth });
      if (result.mode === "link") {
        await WebBrowser.openBrowserAsync(result.url ?? options.joinUrl);
        return;
      }
      haptic.success();
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  // The server has no welcome flow: straight to the church's "I'm New" form.
  if (options.join === "link") {
    return (
      <AuthScreen back footer={<PrimaryButton label="Open the I'm New form" onPress={() => void WebBrowser.openBrowserAsync(options.joinUrl)} />}>
        <View style={{ paddingTop: 14, paddingHorizontal: 4, gap: 8 }}>
          <LargeTitle>Welcome</LargeTitle>
          <Lead>
            Destiny One uses your ChurchSuite login. Tell the church a bit about yourself and the team will send you an invite to set one up. Then come
            back and sign in with ChurchSuite.
          </Lead>
        </View>
      </AuthScreen>
    );
  }

  if (sent) {
    return (
      <AuthScreen
        back
        footer={
          <View style={{ gap: 6 }}>
            <PrimaryButton label="Back to sign in" onPress={() => router.back()} />
            <SecondaryButton label="Open My ChurchSuite" onPress={() => void WebBrowser.openBrowserAsync(options.myChurchSuiteUrl)} />
          </View>
        }
      >
        <View style={{ paddingTop: 14, paddingHorizontal: 4, gap: 8 }}>
          <LargeTitle>Check your email</LargeTitle>
          <Lead>
            ChurchSuite will email {email.trim()} an invite to set up your login. It can take a few minutes. Once you&apos;ve set your password, come back
            and tap Sign in with ChurchSuite.
          </Lead>
          <Lead>If you already have a ChurchSuite login, you can sign in with it now.</Lead>
        </View>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen back footer={<PrimaryButton label="Send my invite" onPress={send} busy={busy} disabled={!firstName.trim() || !email.trim() || !dob.trim()} />}>
      <View style={{ paddingTop: 14, paddingHorizontal: 4, gap: 8 }}>
        <LargeTitle>New here?</LargeTitle>
        <Lead>Destiny One uses your ChurchSuite login. Tell us who you are and ChurchSuite will email you an invite to set one up.</Lead>
      </View>
      <View style={{ marginTop: 24, gap: 18 }}>
        <View style={{ gap: 8 }}>
          <FieldLabel>First name</FieldLabel>
          <Field accessibilityLabel="First name" value={firstName} onChangeText={setFirstName} autoCapitalize="words" autoComplete="given-name" textContentType="givenName" />
        </View>
        <View style={{ gap: 8 }}>
          <FieldLabel>Last name</FieldLabel>
          <Field accessibilityLabel="Last name" value={lastName} onChangeText={setLastName} autoCapitalize="words" autoComplete="family-name" textContentType="familyName" />
        </View>
        <View style={{ gap: 8 }}>
          <FieldLabel>Email</FieldLabel>
          <Field accessibilityLabel="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="name@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
          />
        </View>
        <View style={{ gap: 8 }}>
          <FieldLabel>Date of birth</FieldLabel>
          <Field accessibilityLabel="Date of birth" value={dob} onChangeText={(v) => setDob(maskDob(v))} placeholder="DD / MM / YYYY" keyboardType="number-pad" inputStyle={{ fontVariant: ["tabular-nums"] }} />
          <Text style={{ paddingHorizontal: 4, fontSize: 13, lineHeight: 18, color: t.subtle }}>
            You need to be {MIN_AGE} or over. The church uses it to keep under-18s safe.
          </Text>
        </View>
        <FormError message={error} />
      </View>
    </AuthScreen>
  );
}
