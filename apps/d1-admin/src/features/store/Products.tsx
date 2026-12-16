// The shop's products: what they are, their pictures, and the stock of each size and colour.

import { useState } from "react";
import { useDraft, Fields, missing, useFilePick, type Field } from "@/components/form";
import { Icon } from "@/components/Icon";
import { Ask, money, Pill, Resource } from "@/components/kit";
import { ErrorNote, Switch } from "@/components/ui";
import { openOnWeb } from "@/lib/areas";
import { plural } from "@/lib/format";
import { send, upload, type Row } from "@/lib/site";

const FIELDS: Field[] = [
  { key: "name", label: "Name", required: true },
  { key: "description", label: "Description", type: "area", rows: 4 },
  { key: "base_price_pennies", label: "Price", type: "money", half: true },
  { key: "product_type", label: "Kind", type: "select", required: true, half: true, options: [["clothing", "Clothing"], ["books", "Books"], ["other", "Something else"]] },
  { key: "category", label: "Category", half: true, placeholder: "Hoodies" },
  { key: "fit", label: "Fit", type: "select", required: true, half: true, options: [["unisex", "Unisex"], ["male", "Men's"], ["female", "Women's"], ["kids", "Kids'"]], when: (v) => v.product_type === "clothing" },
];
const SWITCHES: Field[] = [
  { key: "is_published", label: "In the shop", type: "switch", hint: "Off hides it from everyone." },
  { key: "is_featured", label: "Featured", type: "switch", hint: "Shown first on the shop page." },
];

const stock = (p: Row) => (p.variants as Row[]).filter((v) => v.is_active).reduce((n, v) => n + (v.stock ?? 0), 0);

function Variants({ rows, set }: { rows: Row[]; set: (rows: Row[]) => void }) {
  const change = (i: number, patch: Row) => set(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <h3>Sizes, colours and stock</h3>
      {rows.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.3fr 72px 38px 28px", gap: 6, alignItems: "center" }}>
          {["Size", "Colour", "Stock", "On", ""].map((h, i) => <span key={i} className="hint" style={{ fontWeight: 600 }}>{h}</span>)}
          {rows.map((v, i) => [
            <input key={`s${i}`} className="input" aria-label={`Size, row ${i + 1}`} value={v.size ?? ""} onChange={(e) => change(i, { size: e.target.value })} />,
            <input key={`c${i}`} className="input" aria-label={`Colour, row ${i + 1}`} value={v.color ?? ""} onChange={(e) => change(i, { color: e.target.value })} />,
            <input key={`n${i}`} className="input" type="number" min={0} aria-label={`Stock, row ${i + 1}`} value={v.stock ?? 0} onChange={(e) => change(i, { stock: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })} />,
            <Switch key={`a${i}`} on={v.is_active !== false} label={`On sale, row ${i + 1}`} onChange={(on) => change(i, { is_active: on })} />,
            <button key={`x${i}`} type="button" className="ib sm" aria-label={`Remove row ${i + 1}`} onClick={() => set(rows.filter((_, j) => j !== i))}><Icon name="x" size={13} /></button>,
          ])}
        </div>
      )}
      <div><button type="button" className="btn" onClick={() => set([...rows, { size: "", color: rows.at(-1)?.color ?? "", color_hex: rows.at(-1)?.color_hex ?? null, stock: 0, is_active: true, price_pennies: null, sku: null }])}><Icon name="plus" size={14} /> Add a size or colour</button></div>
    </div>
  );
}

function Edit({ product, onSaved }: { product: Row; onSaved: (stored: Row) => void }) {
  const start = { ...Object.fromEntries([...FIELDS, ...SWITCHES].map((f) => [f.key, product[f.key] ?? null])), images: product.images ?? [], variants: [...(product.variants as Row[])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)) };
  const d = useDraft(start, async ({ variants, ...rest }) => {
    // Stock goes down as people buy, so it's only sent when it was changed here.
    const touched = JSON.stringify(variants) !== JSON.stringify(start.variants);
    const body = touched ? { ...rest, variants: (variants as Row[]).map((x, i) => ({ ...x, sort_order: i })) } : rest;
    // New sizes get their ids from the website, so the form is made again from
    // what it stored; otherwise saving twice would add them twice.
    onSaved(await send<Row>("PUT", `store/products/${product.id}`, body));
  });
  const need = missing(FIELDS, d.values);
  const images = d.values.images as Row[];
  const picture = useFilePick(async (file) => d.set({ images: [...images, await upload(`store/products/${product.id}/images`, file)] }));
  const first = (i: number) => d.set({ images: [images[i], ...images.filter((_, j) => j !== i)] });

  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); if (!need) void d.save(); }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h3>Pictures</h3>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
          {images.map((img, i) => (
            <div key={img.path ?? img.url} style={{ position: "relative" }}>
              <button type="button" aria-label={i === 0 ? "Main picture" : "Make this the main picture"} title={i === 0 ? "Main picture" : "Make this the main picture"} onClick={() => first(i)} style={{ border: 0, padding: 0, background: "none", width: "100%" }}>
                <img className="pic" style={{ aspectRatio: "1", outline: i === 0 ? "2px solid var(--orange)" : undefined }} src={img.url} alt={img.alt ?? ""} />
              </button>
              <button type="button" className="ib sm" aria-label="Remove picture" onClick={() => d.set({ images: images.filter((_, j) => j !== i) })} style={{ position: "absolute", top: 4, right: 4, background: "var(--card)", width: 22, height: 22 }}><Icon name="x" size={12} /></button>
            </div>
          ))}
        </div>
        {picture.input}
        <div><button type="button" className="btn" disabled={picture.busy} onClick={picture.pick}>{picture.busy ? "Sending…" : "Add a picture"}</button></div>
        <ErrorNote error={picture.error} />
      </div>
      <Fields fields={[...FIELDS, ...SWITCHES]} values={d.values} set={d.set} />
      <Variants rows={d.values.variants} set={(variants) => d.set({ variants })} />
      <ErrorNote error={d.error} />
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button className="btn primary" style={{ height: 34, padding: "0 16px" }} disabled={!d.dirty || d.busy || Boolean(need)}>{d.busy ? "Saving…" : "Save changes"}</button>
        <span className="hint">{need}</span>
      </div>
    </form>
  );
}

export function Products({ id }: { id?: string }) {
  const [removed, setRemoved] = useState(0);
  const [stored, setStored] = useState<{ times: number; product: Row } | null>(null);
  return (
    <Resource
      key={removed}
      title="Products"
      sub={(rows) => `${plural(rows.filter((p) => p.is_published).length, "product")} in the shop`}
      path="store/products"
      open={id}
      wide
      name={(p) => p.name}
      pill={(p) => <Pill tone={p.is_published ? "ok" : "done"}>{p.is_published ? "In the shop" : "Hidden"}</Pill>}
      search={(p) => `${p.name} ${p.category ?? ""}`}
      tabs={[{ key: "all", label: "All", match: () => true }, { key: "live", label: "In the shop", match: (p) => p.is_published }, { key: "low", label: "Running low", match: (p) => p.is_published && stock(p) <= 5 }, { key: "hidden", label: "Hidden", match: (p) => !p.is_published }]}
      columns={[
        { label: "Product", cell: (p) => <span style={{ display: "flex", alignItems: "center", gap: 12 }}>{p.images?.[0] ? <img className="thumb" src={p.images[0].url} alt="" /> : <span className="thumb"><Icon name="box" /></span>}{p.name}</span> },
        { label: "Category", width: "18%", cell: (p) => p.category },
        { label: "Price", width: "12%", right: true, cell: (p) => money(p.base_price_pennies) },
        { label: "Stock", width: "12%", right: true, cell: (p) => <span style={{ color: stock(p) <= 5 && p.is_published ? "var(--tint)" : undefined, fontWeight: stock(p) <= 5 ? 600 : 400 }}>{stock(p)}</span> },
        { label: "Status", width: "16%", cell: (p) => <Pill tone={p.is_published ? "ok" : "done"}>{p.is_published ? "In the shop" : "Hidden"}</Pill> },
      ]}
      create={{ label: "New product", title: "New product", fields: FIELDS, initial: { product_type: "clothing", fit: "unisex", base_price_pennies: null }, send: (v) => send("POST", "store/products", v), action: "Create, then add pictures" }}
      bottom={(p) => (
        <>
          <Edit key={stored?.product.id === p.id ? stored!.times : 0} product={stored?.product.id === p.id ? stored!.product : p} onSaved={(product) => setStored({ times: (stored?.times ?? 0) + 1, product })} />
          <div style={{ display: "flex", gap: 8, borderTop: "0.5px solid var(--sep)", paddingTop: 16 }}>
            {p.is_published && <button className="btn" onClick={() => openOnWeb(`/shop/${p.slug}`)}>See it in the shop</button>}
            <Ask label="Delete" title={`Delete ${p.name}?`} text="It goes from the shop, with its pictures and stock. Past orders keep their details. This can't be undone. To take it off sale for now, switch off In the shop instead." run={async () => { await send("DELETE", `store/products/${p.id}`, undefined, ["removing", "delete a product"]); setRemoved((n) => n + 1); }} />
          </div>
        </>
      )}
      empty="No products here"
    />
  );
}
