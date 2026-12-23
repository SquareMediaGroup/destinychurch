"use client";

import { useCallback, useState } from "react";
import { PageHeader, ErrorNote, Toggle, cardClass, inputClass, labelClass, primaryBtn } from "@/components/admin/AdminUI";
import { fetchAdminJson, useAdminLoader } from "@/lib/useAdminLoader";
import { adminSend } from "@/lib/destinyOne/adminClient";
import { ADMIN_API, type AdminSettings } from "@/lib/destinyOne/adminTypes";

interface ChurchSuiteStatus {
  account: string;
  apiConfigured: boolean;
  signInEnabled: boolean;
  emailSignIn: "admins" | "everyone";
  autoApprove: "all" | "adults" | "none";
  welcomeFlow: boolean;
  apiWorking: boolean | null;
  grantedScopes: string[];
  rotasWorking: boolean | null;
  planningWorking: boolean | null;
  datesAwayWorking: boolean | null;
  problem: string | null;
  redirectUrl: string;
}

const AUTO_APPROVE: Record<ChurchSuiteStatus["autoApprove"], string> = {
  all: "everyone with an active ChurchSuite record is let straight in",
  adults: "adults are let straight in; under-18s wait for approval",
  none: "everyone waits for approval here",
};

/** ChurchSuite: what's set up and whether it works. Everything is set in Vercel (docs/churchsuite-setup.md), not here. */
function ChurchSuiteSection({ connected }: { connected: boolean }) {
  const [status, setStatus] = useState<ChurchSuiteStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState("");

  async function check() {
    setChecking(true);
    setFailed("");
    try {
      setStatus(await fetchAdminJson<ChurchSuiteStatus>(`${ADMIN_API}/churchsuite/status`));
    } catch (err) {
      setFailed(err instanceof Error ? err.message : "Couldn't check ChurchSuite.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className={`${cardClass} p-6 text-sm`}>
      <p className="font-bold">ChurchSuite: {connected ? "connected" : "not connected"}</p>
      <p className="mt-1 text-destiny-grey/60 dark:text-white/60">
        Once connected, members sign in to Destiny One with their ChurchSuite login, and email sign-in is for Destiny Admin users only. Set up
        in Vercel; see docs/churchsuite-setup.md.
      </p>
      <button className={`${primaryBtn} mt-4`} onClick={() => void check()} disabled={checking}>
        {checking ? "Checking..." : "Check connection"}
      </button>
      {failed && <p className="mt-3 text-red-600">{failed}</p>}
      {status && (
        <dl className="mt-4 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2">
          <dt className="font-semibold">Account</dt>
          <dd>{status.account}.churchsuite.com</dd>
          <dt className="font-semibold">API</dt>
          <dd>
            {!status.apiConfigured ? "Not set up" : status.apiWorking ? "Working" : "Not working"}
            {status.problem ? ` (${status.problem})` : ""}
          </dd>
          {status.grantedScopes.length > 0 && (
            <>
              <dt className="font-semibold">Granted</dt>
              <dd className="break-words">{status.grantedScopes.join(", ")}</dd>
            </>
          )}
          {status.apiConfigured && (
            <>
              <dt className="font-semibold">Rotas</dt>
              <dd>{status.rotasWorking ? "Working" : "Can't be read: allow rotas.read on the OAuth App. The app shows the team list instead"}</dd>
              <dt className="font-semibold">Service plans</dt>
              <dd>{status.planningWorking ? "Working" : "Can't be read: allow planning.read on the OAuth App. The app hides service plans and songs"}</dd>
              <dt className="font-semibold">Dates away</dt>
              <dd>{status.datesAwayWorking ? "Working" : "Can't be saved: allow rotas.write on the OAuth App. The app asks people to tell their team leader instead"}</dd>
            </>
          )}
          <dt className="font-semibold">Sign in</dt>
          <dd>{status.signInEnabled ? "Sign in with ChurchSuite is on" : "Off: everyone signs in with email"}</dd>
          <dt className="font-semibold">Email sign-in</dt>
          <dd>{status.emailSignIn === "admins" ? "Destiny Admin users only" : "Everyone"}</dd>
          <dt className="font-semibold">Approval</dt>
          <dd>{AUTO_APPROVE[status.autoApprove]}</dd>
          <dt className="font-semibold">New people</dt>
          <dd>{status.welcomeFlow ? "Added to the welcome flow, which emails their ChurchSuite invite" : "Sent to the I'm New form (no welcome flow set)"}</dd>
          <dt className="font-semibold">Redirect URL</dt>
          <dd className="break-all font-mono text-xs">{status.redirectUrl}</dd>
        </dl>
      )}
    </section>
  );
}

export default function DestinyOneSettingsPage() {
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [expiry, setExpiry] = useState("30");
  const [minIos, setMinIos] = useState("1");
  const [minAndroid, setMinAndroid] = useState("1");
  const [updateMessage, setUpdateMessage] = useState("");
  const [maintenance, setMaintenance] = useState("");
  const [latest, setLatest] = useState("");
  const [latestNotes, setLatestNotes] = useState("");
  const [bibleId, setBibleId] = useState("");
  const [saved, setSaved] = useState("");

  const load = useCallback(async () => {
    const s = await fetchAdminJson<AdminSettings>(`${ADMIN_API}/settings`);
    setSettings(s);
    setExpiry(String(s.inviteExpiryDays));
    setMinIos(String(s.minBuildIos));
    setMinAndroid(String(s.minBuildAndroid));
    setUpdateMessage(s.forceUpdateMessage ?? "");
    setMaintenance(s.maintenanceMessage ?? "");
    setLatest(s.latestVersion ?? "");
    setLatestNotes(s.latestVersionNotes ?? "");
    setBibleId(String(s.bibleId ?? 113));
  }, []);
  const { error, setError } = useAdminLoader(load);

  type Editable = "allowAccessRequests" | "inviteExpiryDays" | "minBuildIos" | "minBuildAndroid" | "forceUpdateMessage" | "maintenanceMessage" | "latestVersion" | "latestVersionNotes" | "assistantEnabled" | "composedLayoutsEnabled" | "composedLayoutsMinorConsent" | "bibleId";

  async function save(body: Partial<Pick<AdminSettings, Editable>>) {
    setSaved("");
    const res = await adminSend<AdminSettings>("PATCH", "/settings", body);
    if (!res.ok) return setError(res.error);
    setSettings(res.data);
    setSaved("Saved.");
  }

  function saveVersions() {
    if (!settings) return;
    const ios = Number(minIos);
    const android = Number(minAndroid);
    const raised = ios > settings.minBuildIos || android > settings.minBuildAndroid;
    if (raised && !window.confirm("Everyone on an older build will be locked out until they update from the App Store or Google Play. Continue?")) return;
    void save({ minBuildIos: ios, minBuildAndroid: android, forceUpdateMessage: updateMessage });
  }

  function saveMaintenance(message: string) {
    if (message && !window.confirm("This takes the Destiny One app offline for everyone until you clear it. Continue?")) return;
    void save({ maintenanceMessage: message });
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <PageHeader title="App settings" subtitle="How people get into Destiny One, and which app versions can use it." back={{ href: "/admin/destiny-one", label: "Destiny One" }} />
      <ErrorNote>{error}</ErrorNote>
      {saved && <p className="mb-4 rounded-xl bg-success/10 px-4 py-3 text-sm text-success">{saved}</p>}

      {settings && (
        <div className="space-y-4">
          <section className={`${cardClass} p-6`}>
            {/* Toggle's label is only its aria-label — it needs a visible one beside it. */}
            <div className="flex items-center justify-between gap-4">
              <p className="font-bold text-destiny-grey dark:text-white">Let people ask to join</p>
              <Toggle
                checked={settings.allowAccessRequests}
                onChange={(next) => save({ allowAccessRequests: next })}
                label="Let people ask to join"
              />
            </div>
            <p className="mt-2 text-sm text-destiny-grey/60 dark:text-white/60">
              On: anyone who signs in without an invite can send a request for you to approve. Off: Destiny One is invite-only, and
              people without an invite are told to ask for one.
            </p>
          </section>

          <section className={`${cardClass} p-6`}>
            <div className="flex items-center justify-between gap-4">
              <p className="font-bold text-destiny-grey dark:text-white">DestinyAI</p>
              <Toggle checked={settings.assistantEnabled} onChange={(next) => save({ assistantEnabled: next })} label="DestinyAI" />
            </div>
            <p className="mt-2 text-sm text-destiny-grey/60 dark:text-white/60">
              On: everyone has a chat with DestinyAI at the top of Chats and can ask it in any group with @DestinyAI. Off: its chat
              disappears and @DestinyAI does nothing. Old answers stay in their chats. Keep it off until the DPIA and the decision on
              under-18s are signed off.
            </p>
          </section>

          <section className={`${cardClass} p-6`}>
            <div className="flex items-center justify-between gap-4">
              <p className="font-bold text-destiny-grey dark:text-white">DestinyAI composed layouts</p>
              <Toggle checked={settings.composedLayoutsEnabled} onChange={(next) => save({ composedLayoutsEnabled: next })} label="DestinyAI composed layouts" />
            </div>
            <p className="mt-2 text-sm text-destiny-grey/60 dark:text-white/60">
              On: DestinyAI can lay out some answers from approved parts (cards, lists, tables, buttons) instead of plain text.
              Everything it makes is checked, stored for safeguarding review, and falls back to text if it fails a check. Adults
              can turn it off in the app; under-18s only get it if they turn it on, and only a restricted set (no buttons).
              DestinyAI above must also be on. Off switches every composed layout back to plain text straight away.
            </p>
            <label className={`${labelClass} mt-4`} htmlFor="s-minor-consent">Who can turn it on for an under-18</label>
            <select
              id="s-minor-consent"
              className={inputClass}
              value={settings.composedLayoutsMinorConsent ?? ""}
              onChange={(e) => save({ composedLayoutsMinorConsent: (e.target.value || null) as AdminSettings["composedLayoutsMinorConsent"] })}
            >
              <option value="self">The young person themselves</option>
              <option value="guardian">Only a parent or guardian</option>
              <option value="either">Either</option>
              <option value="">Nobody (under-18s never get it)</option>
            </select>
          </section>

          <section className={`${cardClass} p-6`}>
            <label className={labelClass} htmlFor="s-expiry">Invites expire after (days)</label>
            <div className="flex gap-2">
              <input id="s-expiry" type="number" min={1} max={365} className={inputClass} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
              <button className={primaryBtn} onClick={() => save({ inviteExpiryDays: Number(expiry) })}>Save</button>
            </div>
          </section>

          <section className={`${cardClass} p-6`}>
            <h2 className="font-bold">App versions</h2>
            <p className="mt-1 mb-4 text-sm text-destiny-grey/60 dark:text-white/60">
              Anyone on a build below these numbers sees an &quot;update the app&quot; screen instead of their chats. Only raise them to retire a
              broken build, or after a change older builds can&apos;t handle. The build number is shown in App Store Connect and Google Play Console.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelClass} htmlFor="s-min-ios">Lowest iOS build allowed</label>
                <input id="s-min-ios" type="number" min={1} className={inputClass} value={minIos} onChange={(e) => setMinIos(e.target.value)} />
              </div>
              <div>
                <label className={labelClass} htmlFor="s-min-android">Lowest Android build allowed</label>
                <input id="s-min-android" type="number" min={1} className={inputClass} value={minAndroid} onChange={(e) => setMinAndroid(e.target.value)} />
              </div>
            </div>
            <label className={`${labelClass} mt-4`} htmlFor="s-update-message">Message on the update screen (optional)</label>
            <textarea
              id="s-update-message"
              rows={2}
              maxLength={500}
              className={inputClass}
              placeholder="This version of Destiny One is out of date. Update it to keep chatting."
              value={updateMessage}
              onChange={(e) => setUpdateMessage(e.target.value)}
            />
            <button className={`${primaryBtn} mt-3`} onClick={saveVersions}>Save</button>
          </section>

          <section className={`${cardClass} p-6`}>
            <h2 className="font-bold">Update available prompt</h2>
            <p className="mt-1 mb-4 text-sm text-destiny-grey/60 dark:text-white/60">
              Anyone on an older version sees a one-off &quot;update available&quot; message listing what&apos;s new, with an Update button and a
              Not now button. It never blocks them, and each person sees it once per version. Use it for X.X releases: the last number is ignored,
              so 0.13.1 never prompts someone on 0.13.0. For a release everyone must have, raise the lowest builds above instead. Leave the
              version blank to turn it off.
            </p>
            <label className={labelClass} htmlFor="s-latest">Latest version in the stores</label>
            <input
              id="s-latest"
              className={inputClass}
              placeholder="0.13"
              inputMode="decimal"
              maxLength={14}
              value={latest}
              onChange={(e) => setLatest(e.target.value)}
            />
            <label className={`${labelClass} mt-4`} htmlFor="s-latest-notes">What&apos;s new (one feature per line)</label>
            <textarea
              id="s-latest-notes"
              rows={4}
              maxLength={1000}
              className={inputClass}
              placeholder={"Archive chats you don't need right now\nDestinyAI answers as it writes"}
              value={latestNotes}
              onChange={(e) => setLatestNotes(e.target.value)}
            />
            <button className={`${primaryBtn} mt-3`} onClick={() => save({ latestVersion: latest.trim(), latestVersionNotes: latestNotes })}>
              Save
            </button>
          </section>

          <section className={`${cardClass} p-6`}>
            <h2 className="font-bold">Bible version</h2>
            <p className="mt-1 mb-4 text-sm text-destiny-grey/60 dark:text-white/60">
              The version used for verse cards, the verse of the day and sermon notes, from YouVersion. Use the number in the
              version&apos;s bible.com address (bible.com/bible/<strong>113</strong>/JHN.3.16.NIVUK is the NIV UK). The church needs that
              publisher&apos;s licence on the YouVersion Platform. Messages already sent keep the version they were sent with.
            </p>
            <label className={labelClass} htmlFor="s-bible">YouVersion Bible id</label>
            <input id="s-bible" className={inputClass} inputMode="numeric" maxLength={6} value={bibleId} onChange={(e) => setBibleId(e.target.value.replace(/\D/g, ""))} />
            <button className={`${primaryBtn} mt-3`} onClick={() => save({ bibleId: Number(bibleId) || 113 })}>
              Save
            </button>
          </section>

          <section className={`${cardClass} p-6`}>
            <h2 className="font-bold">Maintenance</h2>
            <p className="mt-1 mb-4 text-sm text-destiny-grey/60 dark:text-white/60">
              {settings.maintenanceMessage
                ? "The app is offline. Everyone sees the message below instead of their chats."
                : "Emergency off switch. When a message is set, everyone sees it instead of their chats until you clear it."}
            </p>
            <label className={labelClass} htmlFor="s-maintenance">Maintenance message</label>
            <textarea
              id="s-maintenance"
              rows={2}
              maxLength={500}
              className={inputClass}
              placeholder="Destiny One is down for maintenance. We'll be back shortly."
              value={maintenance}
              onChange={(e) => setMaintenance(e.target.value)}
            />
            <div className="mt-3 flex gap-2">
              <button className={primaryBtn} disabled={!maintenance.trim()} onClick={() => saveMaintenance(maintenance.trim())}>
                {settings.maintenanceMessage ? "Update message" : "Take the app offline"}
              </button>
              {settings.maintenanceMessage && (
                <button className={primaryBtn} onClick={() => { setMaintenance(""); saveMaintenance(""); }}>
                  Bring the app back online
                </button>
              )}
            </div>
          </section>

          <section className={`${cardClass} p-6 text-sm`}>
            <p className="font-bold">Message retention: {settings.retentionDays} days</p>
            <p className="mt-1 text-destiny-grey/60 dark:text-white/60">
              Messages older than this are deleted automatically, including deleted ones held for safeguarding. This is set by the
              safeguarding policy (environment setting D1_MESSAGE_RETENTION_DAYS), not here.
            </p>
          </section>

          <ChurchSuiteSection connected={settings.churchSuiteConfigured} />
        </div>
      )}
    </div>
  );
}
