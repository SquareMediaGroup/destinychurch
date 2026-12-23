// Profile tab (D1–D5), grouped the way iOS Settings is: your name and picture
// at the top (tap the name to change it, the picture to change that), then
// Account, Preferences, Privacy and safety, Support and Your data, each under a
// heading. Sign out and the version at the bottom. On iOS 26 the title and the
// blur under it are the system's (_layout.tsx).

import { useRef, useState, type ComponentType, type ReactNode } from "react";
import { ActivityIndicator, Alert, Animated, Platform, Pressable, Share, Switch, Text, View } from "react-native";
import { ScrollEdgeBlur, useScrollEdge } from "@/components/ScrollEdgeBlur";
import { router, type Href } from "expo-router";
import AppIcon from "@/app/app-icon";
import Appearance from "@/app/appearance";
import BibleCopyright from "@/app/bible-copyright";
import Blocked from "@/app/blocked";
import ChatSafety from "@/app/chat-safety";
import Help from "@/app/help";
import Notes from "@/app/notes";
import Notifications from "@/app/notifications";
import StorageData from "@/app/storage-data";
import WhatsNew from "@/app/whats-new";
import { SplitView, useTwoPane } from "@/components/Pane";
import { setPanes, usePanes } from "@/state/panes";
import * as ImagePicker from "expo-image-picker";
import { File, Paths } from "expo-file-system";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTabBarClearance, withTabBarInsets } from "@/components/ScreenInsets";
import { D1_ROLE_LABELS, topRole } from "@destiny/shared";
import Constants from "expo-constants";
import { namedVersion } from "@/lib/releases";
import { openDocument } from "@/components/SafetyNotice";
import { useFearfullyMade } from "@/components/EasterEggs";
import { liquidGlass } from "@/components/GlassSurface";
import { Icon } from "@/components/Icon";
import { Avatar, Card, CardButton, LargeTitle, SectionLabel, Separator, SettingsRow } from "@/components/ui";
import { api } from "@/lib/api";
import { cleanImage } from "@/lib/cleanImage";
import { useComposedLayoutPrefs } from "@/lib/queries";
import { queryClient } from "@/lib/queryClient";
import { canChangeAppIcon, useAppIcon } from "@/state/appIcon";
import { errorMessage, useSession } from "@/state/session";
import { choose } from "@/lib/choose";
import { haptic } from "@/lib/haptics";
import { ORANGE, INK, useTheme } from "@/theme/tokens";

const BETA_TAPS = 10;
const TAP_WINDOW_MS = 2000;

// The pages that can sit beside the list. The rest are short tasks that close
// themselves when done, so they still open over everything.
const PAGES: Record<string, ComponentType> = {
  "app-icon": AppIcon,
  appearance: Appearance,
  notifications: Notifications,
  "storage-data": StorageData,
  notes: Notes,
  blocked: Blocked,
  "chat-safety": ChatSafety,
  "bible-copyright": BibleCopyright,
  help: Help,
  "whats-new": WhatsNew,
};

export default withTabBarInsets(ProfileTab);

function ProfileTab() {
  const split = useTwoPane();
  const { page, pageParams } = usePanes();
  const Page = PAGES[page] ?? Appearance;
  // Not inside SplitView when folded: iOS's large title only follows a list that is the screen's first view.
  if (!split) return <Profile />;
  return <SplitView left={<Profile />} right={<Page key={page} />} params={pageParams} setParams={(next) => setPanes({ pageParams: { ...pageParams, ...next } })} />;
}

function Profile() {
  const t = useTheme();
  const split = useTwoPane();
  const native = liquidGlass && !split;
  const show = (page: keyof typeof PAGES & string) => {
    if (split) setPanes({ page, pageParams: {} });
    else router.push(`/${page}` as Href);
  };
  // Includes the tab bar, wherever the system put it (the side, on iPhone Duo).
  const insets = useSafeAreaInsets();
  const bottomPad = useTabBarClearance(110);
  const edge = useScrollEdge();
  const { me, setMe, email, signOut, accounts } = useSession();
  const others = accounts.length - 1;
  const [signingOut, setSigningOut] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const taps = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fearfullyMade = useFearfullyMade();
  const icon = useAppIcon();
  // Only offered once the church has switched composed layouts on.
  const { data: layoutPrefs } = useComposedLayoutPrefs();

  const top = me ? topRole(me.roles) : null;
  const role = top ? D1_ROLE_LABELS[top] : "Member";

  const [exporting, setExporting] = useState(false);
  const [savingReceipts, setSavingReceipts] = useState(false);

  async function setReadReceipts(on: boolean) {
    if (!me) return;
    setSavingReceipts(true);
    setMe({ ...me, readReceipts: on }); // the switch moves at once
    try {
      setMe(await api.updateSettings({ readReceipts: on }));
      // Back on: chats catch up on how far everyone has read (the orange ticks).
      if (on) void queryClient.invalidateQueries({ queryKey: ["messages"] });
    } catch (err) {
      setMe({ ...me, readReceipts: !on });
      Alert.alert("Couldn't change read receipts", errorMessage(err));
    } finally {
      setSavingReceipts(false);
    }
  }

  /**
   * Saves everything we hold as a .json file and opens the share sheet on it,
   * so it can go to Files, AirDrop or email as a proper file. (It used to be
   * pasted into the share sheet as one enormous message.) Android's share
   * sheet can't take a file this way, so it still gets the text there.
   */
  async function exportData() {
    if (exporting) return;
    setExporting(true);
    try {
      const data = await api.exportMyData();
      const json = JSON.stringify(data, null, 2);
      if (Platform.OS === "ios") {
        const file = new File(Paths.cache, `destiny-one-data-${data.exportedAt.slice(0, 10)}.json`);
        if (file.exists) file.delete();
        file.create();
        await file.write(json);
        await Share.share({ url: file.uri, title: "My Destiny One data" });
      } else {
        await Share.share({ title: "My Destiny One data", message: json });
      }
    } catch (err) {
      Alert.alert("Couldn't download your data", errorMessage(err));
    } finally {
      setExporting(false);
    }
  }

  /** With a picture set: choose a new one or remove it. Without: straight to the photo picker. */
  function changeAvatar() {
    if (!me?.avatarUrl) {
      void pickAvatar();
      return;
    }
    choose("Profile picture", [
      { label: "Choose photo", run: () => void pickAvatar() },
      { label: "Remove picture", destructive: true, run: () => void removeAvatar() },
    ]);
  }

  async function removeAvatar() {
    setAvatarBusy(true);
    try {
      setMe(await api.removeAvatar());
    } catch (err) {
      Alert.alert("Couldn't remove your picture", errorMessage(err));
    } finally {
      setAvatarBusy(false);
    }
  }

  /**
   * A tap on the version opens What's new; 10 quick taps in a row open the
   * hidden beta tester screen instead. The count restarts after 2 seconds idle.
   */
  function tapVersion() {
    taps.current += 1;
    if (tapTimer.current) clearTimeout(tapTimer.current);
    if (taps.current >= BETA_TAPS) {
      taps.current = 0;
      haptic.success();
      router.push("/beta");
      return;
    }
    tapTimer.current = setTimeout(() => {
      // A single tap opens What's new, as before; a few stray ones do nothing.
      if (taps.current === 1) show("whats-new");
      taps.current = 0;
    }, TAP_WINDOW_MS);
  }

  function confirmSignOut() {
    Alert.alert(
      "Sign out?",
      others > 0 ? "You'll switch to your other account on this phone." : "You can sign back in with your email at any time.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Sign out on all devices", style: "destructive", onPress: () => void doSignOut(true) },
        { text: "Sign out", style: "destructive", onPress: () => void doSignOut(false) },
      ],
    );
  }

  async function doSignOut(everywhere: boolean) {
    setSigningOut(true);
    try {
      await signOut({ everywhere });
    } finally {
      setSigningOut(false);
    }
    // Another account signed in on this phone takes over; otherwise, the welcome screen.
    router.replace("/");
  }

  async function pickAvatar() {
    // No permission request and no allowsEditing: both slow the picker down. The square crop happens in cleanImage.
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: false });
    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setAvatarBusy(true);
    try {
      // A fresh copy with no hidden details (no GPS location), as for chat photos.
      const clean = await cleanImage(asset.uri, asset.fileName ?? "avatar.jpg", asset.mimeType ?? "image/jpeg", { square: true });
      const file = { uri: clean.uri, name: clean.name, type: clean.mimeType } as unknown as Blob;
      setMe(await api.uploadAvatar(file));
    } catch (err) {
      Alert.alert("Couldn't update your picture", errorMessage(err));
    } finally {
      setAvatarBusy(false);
    }
  }

  return (
    <>
    <Animated.ScrollView
      onScroll={native ? undefined : edge.onScroll}
      scrollEventThrottle={16}
      style={{ flex: 1, backgroundColor: t.grouped }}
      contentInsetAdjustmentBehavior={native ? "automatic" : "never"}
      contentContainerStyle={{ paddingTop: native ? 8 : insets.top + 52, paddingLeft: insets.left + 16, paddingRight: insets.right + 16, paddingBottom: native ? 24 : bottomPad, gap: 22 }}
    >
      {native ? null : <LargeTitle style={{ paddingHorizontal: 4 }}>Profile</LargeTitle>}

      <Card style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 16, paddingLeft: 16 }}>
        <Pressable onPress={changeAvatar} onLongPress={fearfullyMade.onLongPress} disabled={avatarBusy} accessibilityRole="button" accessibilityLabel={me?.avatarUrl ? "Change or remove your picture" : "Add a picture"} style={{ opacity: avatarBusy ? 0.5 : 1 }}>
          <Avatar name={me?.displayName ?? ""} uri={me?.avatarUrl} size={60} />
          {avatarBusy && (
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
              <ActivityIndicator color={t.text} />
            </View>
          )}
        </Pressable>
        {/* The name side of the card is the way to change your name, as in iOS Settings. */}
        <Pressable
          onPress={() => router.push("/edit-name")}
          accessibilityRole="button"
          accessibilityLabel={`${me?.displayName ?? "Your name"}, ${role}. Change name`}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, paddingRight: 16, alignSelf: "stretch", opacity: pressed ? 0.6 : 1 })}
        >
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text numberOfLines={1} style={{ fontSize: 20, fontWeight: "600", color: t.text }}>{me?.displayName}</Text>
            <Text numberOfLines={1} style={{ fontSize: 15, color: t.muted }}>
              {role}
              {email ? ` · ${email}` : ""}
            </Text>
            <Text style={{ fontSize: 14, color: t.subtle, marginTop: 2 }}>Change name</Text>
          </View>
          <Icon name="chevronRight" size={14} color={t.subtle} strokeWidth={2.4} />
        </Pressable>
      </Card>

      <Section title="Account">
        <SettingsRow icon="mail" label="Email" onPress={() => router.push("/change-email")} />
        <Separator inset={62} />
        <SettingsRow icon="lock" label="Password" onPress={() => router.push("/set-password")} />
        <Separator inset={62} />
        <SettingsRow icon="plus" label="Add account" onPress={() => router.push("/add-account")} />
        {others > 0 ? (
          <>
            <Separator inset={62} />
            <SettingsRow icon="people" label="Switch account" value={String(accounts.length)} onPress={() => router.push("/accounts")} />
          </>
        ) : null}
      </Section>

      <Section title="Notes">
        <SettingsRow icon="docLines" label="Sermon notes" onPress={() => show("notes")} />
      </Section>

      <Section title="Preferences">
        <SettingsRow icon="bell" iconBg={ORANGE} iconColor={INK} label="Notifications" onPress={() => show("notifications")} />
        <Separator inset={62} />
        <SettingsRow icon="sliders" label="Appearance" onPress={() => show("appearance")} />
        {canChangeAppIcon ? (
          <>
            <Separator inset={62} />
            <SettingsRow icon="apps" label="App icon" value={icon.label} onPress={() => show("app-icon")} />
          </>
        ) : null}
        <Separator inset={62} />
        <SettingsRow icon="storage" label="Storage and data" onPress={() => show("storage-data")} />
        {layoutPrefs?.available ? (
          <>
            <Separator inset={62} />
            <SettingsRow icon="sparkle" label="DestinyAI layouts" value={layoutPrefs.enabled ? "On" : "Off"} onPress={() => router.push("/composed-layouts")} />
          </>
        ) : null}
      </Section>

      <Section title="Privacy and safety">
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 10, paddingHorizontal: 16 }}>
          <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: t.avatar, alignItems: "center", justifyContent: "center" }}>
            <Icon name="check" size={18} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 17, color: t.text }}>Read receipts</Text>
            <Text style={{ fontSize: 13, color: t.muted }}>Turn off and no one sees when you&apos;ve read their messages, and you don&apos;t see theirs.</Text>
          </View>
          <Switch value={me?.readReceipts ?? true} onValueChange={(on) => void setReadReceipts(on)} disabled={savingReceipts} trackColor={{ true: ORANGE }} accessibilityLabel="Read receipts" />
        </View>
        <Separator inset={62} />
        <SettingsRow icon="block" label="Blocked people" value={me?.blocked.length ? String(me.blocked.length) : undefined} onPress={() => show("blocked")} />
        <Separator inset={62} />
        <SettingsRow icon="shield" label="How your chats are kept safe" onPress={() => show("chat-safety")} />
        <Separator inset={62} />
        <SettingsRow icon="doc" label="Privacy notice" onPress={() => openDocument("privacy")} />
        <Separator inset={62} />
        <SettingsRow icon="terms" label="Terms" onPress={() => openDocument("terms")} />
        <Separator inset={62} />
        <SettingsRow icon="docLines" label="Bible copyright" onPress={() => show("bible-copyright")} />
      </Section>

      <Section title="Support">
        <SettingsRow icon="help" label="Help" onPress={() => show("help")} />
        <Separator inset={62} />
        <SettingsRow icon="sparkle" label="What's new" onPress={() => show("whats-new")} />
        <Separator inset={62} />
        <SettingsRow icon="flag" label="Report a problem" onPress={() => router.push({ pathname: "/feedback", params: { kind: "problem" } })} />
        <Separator inset={62} />
        <SettingsRow icon="megaphone" label="Send feedback" onPress={() => router.push({ pathname: "/feedback", params: { kind: "idea" } })} />
      </Section>

      <Section title="Your data">
        <SettingsRow icon="download" label={exporting ? "Preparing your data..." : "Download my data"} onPress={exporting ? undefined : () => void exportData()} />
        <Separator inset={62} />
        <SettingsRow icon="trash" iconBg="#D93A2B" label="Delete my account" onPress={() => router.push("/delete-account")} />
      </Section>

      <CardButton label="Sign out" busy={signingOut} onPress={confirmSignOut} />
      <Pressable onPress={tapVersion} accessibilityRole="button" accessibilityLabel={`Destiny One ${namedVersion(Constants.expoConfig?.version ?? "")}. What's new`} hitSlop={8}>
        <Text style={{ textAlign: "center", fontSize: 13, color: t.subtle }}>Destiny One {namedVersion(Constants.expoConfig?.version ?? "")}</Text>
      </Pressable>
    </Animated.ScrollView>
    {native ? null : <ScrollEdgeBlur background={t.grouped} title="Profile" scrollY={edge.scrollY} />}
    {fearfullyMade.node}
    </>
  );
}

/** A heading over a card of rows, as in iOS Settings. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 7 }}>
      <SectionLabel>{title}</SectionLabel>
      <Card>{children}</Card>
    </View>
  );
}
