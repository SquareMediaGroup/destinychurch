"use server";

import { headers } from "next/headers";
import { Resend } from "resend";
import { escapeHtml } from "@/lib/formEmail";
import { clientIp, limitKey, sharedRateLimit } from "@/lib/rateLimit";

/**
 * A Markdown code block GitHub shows exactly as typed: no mentions, links or
 * formatting. The fence is one backtick longer than any run in the text, so the
 * text can't close it early.
 */
function fenced(text: string): string {
  const longestRun = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longestRun + 1);
  return `${fence}text\n${text}\n${fence}`;
}

/** The page's address without its query or fragment, which can hold sign-in tokens or private links. */
function publicPageUrl(value: string): string {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
  } catch {
    return "";
  }
}

/** The reporter's details go to the tech team by email only: the GitHub repository is public. */
async function emailReporter(name: string, email: string, issueUrl: string) {
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: "Destiny Church <noreply@support.squaremediagroup.org>",
      to: "techteam@destinytees.uk",
      replyTo: email,
      subject: "Bug report: who sent it",
      html: `<p>Reported by ${escapeHtml(name)} (${escapeHtml(email)}).</p><p>${escapeHtml(issueUrl)}</p><p>The GitHub issue is public, so please keep their details out of it.</p>`,
    });
    if (error) console.error("📧 Bug reporter's details not sent:", error);
  } catch (err) {
    console.error("📧 Bug reporter's details not sent:", err);
  }
}

// Public (every page's footer) and it opens GitHub issues with our token, so
// it is throttled per IP and fenced with a honeypot — without these anyone
// could script unlimited issues onto the repo.
export async function submitBugReport(formData: FormData) {
  // Honeypot first, answered like a success so a bot can't learn what tripped it.
  if (formData.get("website")?.toString().trim()) {
    return { success: true };
  }

  const limited = await sharedRateLimit(await limitKey("bugreport", clientIp(await headers())), 3);
  if (limited) {
    return { success: false, error: "Too many reports. Please wait a few minutes and try again." };
  }

  const name = formData.get("name")?.toString().trim();
  const email = formData.get("email")?.toString().trim();
  const steps = formData.get("steps")?.toString().trim();
  const pageUrl = publicPageUrl(formData.get("pageUrl")?.toString().trim() ?? "");

  if (!name || !email || !steps) {
    return { success: false, error: "Please fill in your name, email and how to reproduce the bug." };
  }

  if (name.length > 120 || email.length > 254 || steps.length > 5000 || pageUrl.length > 500) {
    return { success: false, error: "That's longer than we can take — please shorten it." };
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return { success: false, error: "Please enter a valid email address." };
  }

  const githubToken = process.env.GITHUB_TOKEN;
  if (!githubToken) {
    console.error("🐛 GitHub token is missing in environment variables.");
    return { success: false, error: "Server misconfiguration. Please try again later." };
  }

  // Everything the visitor typed goes inside fenced blocks. This form is open
  // to anyone, and as plain Markdown it let a stranger @mention (and so email)
  // any GitHub user from our repository, link wherever they liked, and write
  // text addressed to whoever, or whatever tool, reads the issue next.
  const issueTitle = `Bug Report${pageUrl ? `: ${new URL(pageUrl).pathname.replace(/[@`<>\r\n]/g, " ").slice(0, 100)}` : ""}`;
  const issueBody = `
${pageUrl ? `**Page**\n${fenced(pageUrl)}\n` : ""}
### How to reproduce
${fenced(steps)}
`;

  try {
    const response = await fetch("https://api.github.com/repos/SquareMediaGroup/destinychurch/issues", {
      method: "POST",
      headers: {
        "Accept": "application/vnd.github+json",
        "Authorization": `Bearer ${githubToken}`,
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: issueTitle,
        body: issueBody,
        labels: ["bug", "user-reported"],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`GitHub API error (${response.status}): ${errorText}`);
    }

    const issue = (await response.json().catch(() => null)) as { html_url?: string } | null;
    await emailReporter(name, email, issue?.html_url ?? "The issue link wasn't returned.");

    return { success: true };
  } catch (err) {
    console.error("🐛 Bug report error:", err);
    return { success: false, error: "Something went wrong. Please try again." };
  }
}
