// What iOS says about the keyboard, checked before anyone believes it. When an
// iPhone Duo folds or unfolds after the keyboard has been used, iOS announces
// it as showing with a height of 0, and never says it went away. Taken at face
// value that left a chat's message box floating halfway up the screen.

export interface KeyboardFrame {
  screenY: number;
  height: number;
}

/** Whether there is really a keyboard on screen. */
export function isRealKeyboard(frame: KeyboardFrame | null | undefined): boolean {
  return !!frame && frame.height > 0;
}

/** How much of the bottom of the window it covers. */
export function keyboardCover(frame: KeyboardFrame, windowHeight: number): number {
  if (!isRealKeyboard(frame)) return 0;
  // With Prefer Cross-Fade Transitions on, iOS reports the top as 0.
  return frame.screenY === 0 ? frame.height : Math.max(windowHeight - frame.screenY, 0);
}
