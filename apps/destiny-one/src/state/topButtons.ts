// What the round buttons along the top do on the screen underneath them.
// The buttons themselves live above the navigator (components/TopButtons.tsx)
// so they can morph between screens instead of sliding away with them; each
// screen registers its own actions here. Same tiny-external-store pattern as
// state/jump.ts.

import { useEffect, useSyncExternalStore } from "react";
import type { IconName } from "@/components/Icon";

export interface MenuAction {
  id: string;
  title: string;
  /** SF Symbol. */
  symbol: string;
  disabled?: boolean;
  run: () => void;
}

export interface ListButtons {
  /** The "..." on Chats. Undefined hides it (nothing to act on yet, or selecting). */
  menu?: () => void;
  /** The same choices as a list. On iOS 26 the button opens Apple's pull-down menu with these; `menu` is for everywhere else. */
  menuActions?: MenuAction[];
  /** The + on Chats. Undefined hides it (only leaders can start a group). */
  add?: () => void;
}

export interface ChatButtons {
  /** The search button inside a chat. Undefined hides it (DestinyAI has no search). */
  search?: () => void;
  /** Instead of search, a "..." for the chat's options (DestinyAI, which has no Group info to hold them). */
  options?: () => void;
}

/** A button at the right of a full screen's header (components/HeaderButtons.tsx). */
export interface HeaderButton {
  id: string;
  /** SF Symbol, for iOS 26's glass. */
  symbol: string;
  /** Ours, for everywhere else. */
  icon: IconName;
  label: string;
  /** Finishes or starts something: orange. */
  prominent?: boolean;
  disabled?: boolean;
  onPress: () => void;
}
/** Each list is one piece of glass: a circle for one button, a pill for more. */
export type HeaderGroups = HeaderButton[][];

export interface PageHeader {
  groups: HeaderGroups;
  back: () => void;
}

/** By route, so a page's buttons are there the moment you're back on it. */
let pages: ReadonlyMap<string, PageHeader> = new Map();

export function setPageHeader(route: string, header: PageHeader | null) {
  const next = new Map(pages);
  if (header) next.set(route, header);
  else next.delete(route);
  pages = next;
  emit();
}

/**
 * The page being swiped or dragged away. The stack only drops it once the
 * animation has fully settled, which is too late for the buttons to change.
 */
let leaving: string | null = null;

export function setLeaving(route: string, away: boolean) {
  if (away === (leaving === route)) return;
  leaving = away ? route : null;
  emit();
}

let list: ListButtons = {};
// Null until a chat has registered, which is a moment after it first shows.
let chat: ChatButtons | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Chats registers its actions while it is mounted. */
export function useRegisterListButtons(next: ListButtons) {
  const { menu, menuActions, add } = next;
  useEffect(() => {
    list = { menu, menuActions, add };
    emit();
  }, [menu, menuActions, add]);
  useEffect(
    () => () => {
      list = {};
      emit();
    },
    [],
  );
}

/** A chat registers its actions while it is mounted. */
export function useRegisterChatButtons(next: ChatButtons) {
  const { search, options } = next;
  useEffect(() => {
    chat = { search, options };
    emit();
  }, [search, options]);
  useEffect(
    () => () => {
      chat = null;
      emit();
    },
    [],
  );
}

export const useListButtons = () => useSyncExternalStore(subscribe, () => list);
export const useChatButtons = () => useSyncExternalStore(subscribe, () => chat);
export const useLeavingPage = () => useSyncExternalStore(subscribe, () => leaving);
export const usePageHeaders = () => useSyncExternalStore(subscribe, () => pages);
