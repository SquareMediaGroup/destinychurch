// The slides at the top of the shop.

import { Icon } from "@/components/Icon";
import { Do, Pill, Resource } from "@/components/kit";
import type { Field } from "@/components/form";
import { openOnWeb } from "@/lib/areas";
import { send, useSite, type Row } from "@/lib/site";

const FIELDS: Field[] = [
  { key: "image_url", label: "Picture", type: "image", to: "shop-hero/upload", pathKey: "image_path" },
  { key: "heading", label: "Heading" },
  { key: "subheading", label: "Line under it", type: "area", rows: 2 },
  { key: "cta_text", label: "Button", half: true, placeholder: "Shop now" },
  { key: "cta_link", label: "Goes to", half: true, placeholder: "/shop" },
  { key: "active", label: "Showing", type: "switch" },
];
const name = (s: Row) => s.heading || "Picture only";

export function Hero({ id }: { id?: string }) {
  const slides = useSite<Row[]>("shop-hero").data ?? [];
  const move = (s: Row, by: -1 | 1) => async () => {
    const i = slides.findIndex((x) => x.id === s.id);
    const order = [...slides];
    order.splice(i + by, 0, ...order.splice(i, 1));
    for (const [n, x] of order.entries()) if (x.sort_order !== n) await send("PATCH", `shop-hero/${x.id}`, { sort_order: n });
  };
  return (
    <Resource
      title="Store hero"
      sub={(rows) => `${rows.filter((s) => s.active).length} showing at the top of the shop`}
      path="shop-hero"
      open={id}
      name={name}
      pill={(s) => <Pill tone={s.active ? "ok" : "done"}>{s.active ? "Showing" : "Hidden"}</Pill>}
      columns={[
        { label: "Slide", cell: (s) => <span style={{ display: "flex", alignItems: "center", gap: 12 }}>{s.image_url ? <img className="thumb" style={{ width: 72, height: 42 }} src={s.image_url} alt="" /> : <span className="thumb" style={{ width: 72, height: 42 }}><Icon name="image" /></span>}{name(s)}</span> },
        { label: "Button", width: "24%", cell: (s) => s.cta_text },
        { label: "Status", width: "16%", cell: (s) => <Pill tone={s.active ? "ok" : "done"}>{s.active ? "Showing" : "Hidden"}</Pill> },
      ]}
      header={<button className="btn" onClick={() => openOnWeb("/shop")}>See the shop</button>}
      fields={FIELDS}
      save={(s, v) => send("PATCH", `shop-hero/${s.id}`, v)}
      top={(s) => slides.length > 1 && (
        <div style={{ display: "flex", gap: 8 }}>
          <Do label="Move up" disabled={slides[0]?.id === s.id} run={move(s, -1)} />
          <Do label="Move down" disabled={slides.at(-1)?.id === s.id} run={move(s, 1)} />
        </div>
      )}
      create={{ label: "New slide", title: "New slide", fields: FIELDS, initial: { active: true }, send: (v) => send("POST", "shop-hero", v) }}
      remove={{ title: (s) => `Delete “${name(s)}”?`, text: "The slide and its picture go for good.", send: (s) => send("DELETE", `shop-hero/${s.id}`, undefined, ["removing", "delete a shop slide"]) }}
      empty="No slides yet"
      emptySub="The shop shows its usual heading until you add one."
    />
  );
}
