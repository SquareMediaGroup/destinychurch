// A QR code for a web address, to save as a picture.

import { useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Sheet } from "@/components/ui";

export function QrSheet({ url, name, onClose }: { url: string; name: string; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  return (
    <Sheet label={`QR code for ${name}`} onClose={onClose}>
      <div style={{ padding: 24, display: "flex", flexDirection: "column", alignItems: "center", gap: 14, textAlign: "center" }}>
        <h2 style={{ fontSize: 16, fontWeight: 700 }}>{name}</h2>
        <div style={{ background: "#fff", padding: 14, borderRadius: 12 }}><QRCodeCanvas ref={ref} value={url} size={1024} level="M" marginSize={2} style={{ width: 240, height: 240 }} /></div>
        <span className="subtle selectable" style={{ overflowWrap: "anywhere" }}>{url}</span>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={onClose}>Close</button>
          <button className="btn primary" onClick={() => ref.current?.toBlob((png) => png && void navigator.clipboard.write([new ClipboardItem({ "image/png": png })]).then(onClose))}>Copy the picture</button>
        </div>
      </div>
    </Sheet>
  );
}
