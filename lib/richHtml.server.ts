import "server-only";
import { adminCaller } from "@/lib/adminCaller.server";
import { getRoles } from "@/lib/adminRoles";
import { sanitizeRichHtml } from "@/lib/richHtml";
import { createServiceClient } from "@/utils/supabase/service";

/**
 * Rich text ready to store: trimmed, null when empty, and cleaned unless the
 * caller is a Super Admin (see lib/richHtml.ts for why). Every admin route that
 * saves HTML shown by RichContent must use this.
 *
 * `stored` is the row's current HTML, whose embed blocks are kept as they are.
 */
export async function richHtmlForSave(
  value: unknown,
  stored: readonly (string | null | undefined)[] = [],
): Promise<string | null> {
  const html = typeof value === "string" ? value.trim() : "";
  if (!html) return null;
  if (stored.includes(html)) return html;

  const cleaned = sanitizeRichHtml(html, stored);
  if (cleaned === html) return html;

  const caller = await adminCaller();
  const roles = caller ? await getRoles(createServiceClient(), caller.id) : null;
  return roles?.super_admin ? html : cleaned.trim() || null;
}
