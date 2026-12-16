import { useEffect, useState } from "react";

/**
 * `value`, once it has stopped changing for `ms`. For looking something up as
 * it's typed: "Rom 8:28-30" is one lookup, not one for 8:2, 8:28 and 8:28-30.
 */
export function useSettled<T>(value: T, ms = 600): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
