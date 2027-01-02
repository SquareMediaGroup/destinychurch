import Image from "next/image";
import Link from "next/link";
import { portalEmailLinkAddress, type PortalEmailResult } from "@/lib/portalEmailChange.server";
import { confirmEmail } from "./actions";

export const metadata = {
  title: "Confirm Your Email",
  robots: { index: false },
  // The address bar holds the token, so don't pass it on to other sites.
  referrer: "no-referrer" as const,
};

export const dynamic = "force-dynamic";

const RESULTS: Record<PortalEmailResult, { heading: string; text: string }> = {
  changed: { heading: "Email changed", text: "Use your new email the next time you sign in." },
  expired: {
    heading: "That link has expired",
    text: "Links work once, for an hour. Change your email in the staff portal again to get a new one.",
  },
  taken: {
    heading: "That email is already in use",
    text: "It already has a Destiny Church or Destiny One account. Use a different one.",
  },
  failed: { heading: "Something went wrong", text: "Your email hasn't changed. Open the link and try again." },
};

const BUTTON =
  "inline-flex w-full items-center justify-center rounded-2xl bg-destiny-orange px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-destiny-orange/25 transition hover:brightness-110";

/**
 * Where the staff portal's email-change link lands. It asks for a press rather
 * than changing the email on arrival, because mail scanners open links too.
 */
export default async function ConfirmEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; result?: string | string[] }>;
}) {
  const { token, result } = await searchParams;
  const address = typeof token === "string" ? portalEmailLinkAddress(token) : null;
  const outcome =
    typeof result === "string" && Object.hasOwn(RESULTS, result)
      ? RESULTS[result as PortalEmailResult]
      : RESULTS.expired;

  return (
    <div className="relative flex min-h-screen w-full overflow-hidden bg-destiny-grey">
      <Image src="/img/photos/Hero BKG.webp" alt="" fill sizes="100vw" className="object-cover" />
      <div className="absolute inset-0 bg-gradient-to-br from-black/80 via-black/60 to-destiny-grey/90" />

      <div className="relative z-10 flex w-full flex-col items-center justify-center px-4 py-16">
        <div className="w-full max-w-md">
          <div className="mb-10 flex justify-center">
            <div className="relative h-10 w-[190px]">
              <Image
                src="/img/brand/destiny-logo-color-white.svg"
                alt="Destiny Church"
                fill
                priority
                sizes="190px"
                className="object-contain"
              />
            </div>
          </div>

          <div className="mb-8 text-center">
            <h1 className="text-3xl font-black text-white md:text-4xl">
              {address ? "Confirm your new email" : outcome.heading}
            </h1>
            <p className="mt-3 break-words text-sm text-white/70">
              {address ? (
                <>
                  You&apos;ll sign in with <strong className="text-white">{address}</strong> from now on.
                </>
              ) : (
                outcome.text
              )}
            </p>
          </div>

          <div className="glass rounded-2xl p-8">
            {address ? (
              <form action={confirmEmail}>
                <input type="hidden" name="token" value={token} />
                <button type="submit" className={BUTTON}>
                  Confirm email
                </button>
              </form>
            ) : (
              <Link href="/login" className={BUTTON}>
                Go to sign-in
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
