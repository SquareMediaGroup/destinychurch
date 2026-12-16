// AdminUI.tsx's class tokens (Apple-style since the December 2026 refresh:
// 8px buttons, grouped white cards on a #f5f5f7 page, the darker #c2560a
// orange so white text on it is readable), in a module of their own so code outside the
// admin (the site-wide DialogProvider) can use them without pulling in
// AdminUI.tsx and, through it, the whole motion library. AdminUI re-exports
// them, so admin code keeps importing from there.

export const inputClass =
  "w-full rounded-lg border border-black/[0.12] bg-white px-3 py-2 text-sm text-[#1d1d1f] outline-none transition placeholder:text-black/30 focus:border-[#c2560a]/60 focus:ring-[3px] focus:ring-[#c2560a]/15 dark:border-white/10 dark:bg-destiny-grey-800 dark:text-white dark:placeholder:text-white/25";

export const labelClass =
  "mb-1.5 block text-[13px] font-medium text-[#6e6e73] dark:text-white/55";

export const primaryBtn =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#c2560a] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#a84a08] disabled:opacity-60";

export const ghostBtn =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-black/[0.06] px-4 py-2 text-sm font-semibold text-[#1d1d1f] transition hover:bg-black/10 disabled:opacity-60 dark:bg-white/10 dark:text-white/85 dark:hover:bg-white/15";

export const dangerBtn =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#d70015] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#b50012] disabled:opacity-60";

/** Square icon-only button for row actions. */
export const iconBtn =
  "flex h-8 w-8 items-center justify-center rounded-lg text-destiny-grey/40 transition hover:bg-black/5 hover:text-destiny-orange dark:text-white/40 dark:hover:bg-white/10";

export const cardClass =
  "rounded-2xl bg-white shadow-[0_0_0_0.5px_rgba(0,0,0,0.06),0_1px_3px_rgba(0,0,0,0.05)] dark:bg-destiny-grey-800 dark:shadow-[0_0_0_0.5px_rgba(255,255,255,0.08)]";
