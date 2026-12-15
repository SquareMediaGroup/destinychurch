// Who is calling an /api/admin route: the website's cookie session, or the
// D1 Admin desktop app's bearer token.
//
// middleware.ts has already decided the request may reach the handler, and only
// lets a token through on the sections in lib/desktopApi.ts. This just answers
// "who is it" for handlers that need the user's id.

import "server-only";
import { cookies, headers } from "next/headers";
import { bearerToken } from "@/lib/desktopApi";
import { createClient } from "@/utils/supabase/server";
import { createServiceClient } from "@/utils/supabase/service";

export async function adminCaller(): Promise<{ id: string; email?: string | null } | null> {
  const {
    data: { user },
  } = await createClient(await cookies()).auth.getUser();
  if (user) return user;

  const token = bearerToken((await headers()).get("authorization"));
  if (!token) return null;
  const { data } = await createServiceClient().auth.getUser(token);
  return data.user ?? null;
}
