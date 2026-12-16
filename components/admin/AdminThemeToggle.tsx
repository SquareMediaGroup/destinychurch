"use client";

// The dark-mode control. A 3-way cycle rather than a binary switch, because
// "system" is the sane default (matches the OS, no jarring first-run flash for
// anyone already on a dark OS) and needs its own explicit state rather than
// being folded into "off".
//
// One icon button that cycles light → dark → system → light, matching the
// existing icon-button visual language in AdminHeader.tsx (the keyboard-
// shortcuts button) rather than introducing a new control style.

import { ADMIN_DARK_MODE_ENABLED, useAdminTheme, type AdminTheme } from "@/lib/adminTheme";

const NEXT: Record<AdminTheme, AdminTheme> = {
  light: "dark",
  dark: "system",
  system: "light",
};

const ICON: Record<AdminTheme, string> = {
  light: "light_mode",
  dark: "dark_mode",
  system: "contrast",
};

const LABEL: Record<AdminTheme, string> = {
  light: "Light",
  dark: "Dark",
  system: "Match system",
};

export function AdminThemeToggle({ className = "" }: { className?: string }) {
  const { theme, setTheme } = useAdminTheme();

  // Hidden while dark mode is switched off (see lib/adminTheme.ts).
  if (!ADMIN_DARK_MODE_ENABLED) return null;

  return (
    <button
      type="button"
      onClick={() => setTheme(NEXT[theme])}
      aria-label={`Theme: ${LABEL[theme]}. Click to change.`}
      title={`Theme: ${LABEL[theme]} — click to change`}
      className={`flex h-[30px] w-[30px] items-center justify-center rounded-[7px] bg-transparent text-black/55 transition hover:bg-black/[0.06] hover:text-[#1d1d1f] dark:bg-transparent dark:hover:bg-white/10 dark:text-white/45 dark:hover:text-white ${className}`}
    >
      <span className="material-symbols-rounded text-lg" aria-hidden="true">{ICON[theme]}</span>
    </button>
  );
}
