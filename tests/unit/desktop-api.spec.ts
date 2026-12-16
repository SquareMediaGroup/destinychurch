import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect } from "@playwright/test";
import { DESKTOP_API_SECTIONS, acceptsDesktopToken, bearerToken } from "../../lib/desktopApi";

/**
 * The D1 Admin desktop app signs in to parts of /api/admin with a bearer
 * token. These guard which parts, and that the routes there can see who it is.
 */

const read = (...path: string[]) => readFileSync(join(process.cwd(), ...path), "utf8");

test("the listed sections accept the app's token, at the top and below", () => {
  for (const section of DESKTOP_API_SECTIONS) {
    expect(acceptsDesktopToken(`/api/admin/${section}`)).toBe(true);
    expect(acceptsDesktopToken(`/api/admin/${section}/anything/below`)).toBe(true);
  }
});

test("everything else in the admin stays cookie-only", () => {
  for (const path of [
    "/api/admin",
    "/api/admin/me",
    "/api/admin/me/two-factor",
    "/api/admin/me/backup-codes",
    "/api/admin/logout",
    "/api/admin/onboarding",
    // Starts like a listed section, but isn't one.
    "/api/admin/schedule-export",
    "/api/admin/destiny-one-secrets",
    "/api/admin/hr-export",
    "/api/admin/storefront",
    // Pages, and paths that only contain a listed one.
    "/admin/schedule",
    "/api/portal/api/admin/schedule",
  ]) {
    expect(acceptsDesktopToken(path), path).toBe(false);
  }
});

test("only a bearer Authorization header yields a token", () => {
  expect(bearerToken("Bearer abc.def.ghi")).toBe("abc.def.ghi");
  expect(bearerToken("  bearer   abc  ")).toBe("abc");
  for (const header of [null, undefined, "", "Bearer", "Bearer ", "Basic abc", "abc", "Bearer a b"]) {
    expect(bearerToken(header), String(header)).toBeNull();
  }
});

test("middleware takes a token only when there's no cookie session and the section is listed", () => {
  expect(read("middleware.ts")).toContain("if (!user && acceptsDesktopToken(pathname))");
});

test("no listed route looks the caller up from the cookie alone", () => {
  for (const section of DESKTOP_API_SECTIONS) {
    const dir = join("app", "api", "admin", section);
    expect(existsSync(dir), `${dir} doesn't exist`).toBe(true);
    const routes = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("route.ts"));
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) {
      expect(read(dir, route), `${join(dir, route)}: use adminCaller()`).not.toContain("@/utils/supabase/server");
    }
  }
});
