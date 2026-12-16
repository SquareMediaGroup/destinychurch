// Shown in place of something locked. Asks for Touch ID once when it appears,
// then waits for the button.

import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";

export function LockGate({ title, text, onUnlock, ask = true, children }: { title: string; text: string; onUnlock: () => Promise<void>; /** Ask as soon as it appears. */ ask?: boolean; children?: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const unlock = async () => {
    setBusy(true);
    try {
      await onUnlock();
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (ask && document.hasFocus()) void unlock();
    // Once, when it appears.
  }, []);

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 32, textAlign: "center" }}>
      <span className="need-icon" style={{ width: 56, height: 56, borderRadius: 16 }}><Icon name="lock" size={26} /></span>
      <div style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 360 }}>
        <h2 style={{ fontSize: 17, fontWeight: 600 }}>{title}</h2>
        <p className="muted" style={{ fontSize: 13, lineHeight: "19px" }}>{text}</p>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {children}
        <button className="btn dark" onClick={() => void unlock()} disabled={busy}>Unlock</button>
      </div>
    </div>
  );
}
