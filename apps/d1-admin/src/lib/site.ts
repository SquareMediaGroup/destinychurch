// The website admin's API, for everything under /api/admin that isn't Destiny
// One's own (that's the shared client in lib/api.ts). The website lists which
// sections take the app's token in lib/desktopApi.ts.

import { useQuery } from "@tanstack/react-query";
import { config } from "@/lib/config";
import { confirmAction } from "@/lib/locks";
import { apiFetch } from "@/lib/native";
import { queryClient } from "@/lib/queryClient";
import { accessToken } from "@/lib/supabase";

/* eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows straight from the website's tables; each page names the fields it reads. */
export type Row = Record<string, any>;

interface Init {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  form?: FormData;
}

export async function site<T>(path: string, { method = "GET", body, form }: Init = {}): Promise<T> {
  const token = await accessToken();
  const headers: Record<string, string> = { Authorization: `Bearer ${token ?? ""}` };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await apiFetch(`${config.apiBaseUrl}/api/admin/${path}`, { method, headers, body: form ?? (body === undefined ? undefined : JSON.stringify(body)) });
  if (res.status === 204) return undefined as T;
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) {
    if (json?.error && json.error !== "Unauthorized") throw new Error(json.error);
    if (res.status === 401) throw new Error("The website didn't open this page to the app. If the app was just updated, the website may still be catching up.");
    if (res.status === 413) throw new Error("That file is too big to send.");
    throw new Error("Couldn't reach the website. Please try again.");
  }
  if (json === null) throw new Error("The website sent something the app couldn't read. Please try again.");
  return json;
}

/** A website section's data. `null` waits. */
export function useSite<T>(path: string | null, every?: number) {
  return useQuery({ queryKey: ["site", path], queryFn: () => site<T>(path!), enabled: path !== null, refetchInterval: every });
}

/**
 * One thing about to be edited, always fetched anew: starting from a copy
 * that's a moment old could undo someone else's change. Ready once
 * `isFetchedAfterMount`.
 */
export function useSiteFresh<T>(path: string) {
  return useQuery({ queryKey: ["site", path], queryFn: () => site<T>(path), staleTime: 0 });
}

/** What Touch ID is asked for, when that's switched on in Settings. */
export type Confirm = ["people" | "removing", reason: string];

/** Change something on the website, then refresh everything shown from it. */
export async function send<T = unknown>(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body?: unknown, confirm?: Confirm): Promise<T> {
  if (confirm) await confirmAction(...confirm);
  const result = await site<T>(path, { method, body });
  void queryClient.invalidateQueries({ queryKey: ["site"] });
  return result;
}

/** Send a file, with any extra fields the route takes. */
export async function upload<T = { url: string; path: string }>(path: string, file: File, extra: Record<string, string> = {}): Promise<T> {
  const form = new FormData();
  form.append("file", file);
  for (const [k, v] of Object.entries(extra)) form.append(k, v);
  return site<T>(path, { method: "POST", form });
}

/** The website's public data, which needs no sign-in (sermons, podcast, events). */
export function usePublic<T>(path: string) {
  return useQuery({
    queryKey: ["public", path],
    queryFn: async () => {
      const res = await apiFetch(`${config.apiBaseUrl}/api/app/v1/${path}`);
      const json = (await res.json().catch(() => null)) as { data?: T; status?: string; notice?: string } | null;
      if (!res.ok || !json?.data || json.status === "degraded") throw new Error(json?.notice ?? "Couldn't reach the website. Please try again.");
      return json.data;
    },
    staleTime: 5 * 60_000,
  });
}
