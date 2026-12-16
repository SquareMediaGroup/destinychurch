// Orders from the church shop. They're collected at church, so "sent" means
// handed over. Money goes back through Stripe; this only records it.

import { useState } from "react";
import { Ask, Detail, Do, Facts, money, Pill, SearchBox, Table, type Tone } from "@/components/kit";
import { Icon } from "@/components/Icon";
import { Empty, ErrorNote, Loading, PageHeader, Seg } from "@/components/ui";
import { whenTime } from "@/lib/format";
import { openExternal } from "@/lib/native";
import { send, useSite, type Row } from "@/lib/site";

const STATUS: Record<string, [string, Tone]> = {
  pending: ["Not paid yet", "done"],
  paid: ["To send", "open"],
  fulfilled: ["Sent", "ok"],
  cancelled: ["Cancelled", "done"],
  refunded: ["Refunded", "bad"],
};
const TABS = [["paid", "To send"], ["fulfilled", "Sent"], ["refunded", "Refunded"], ["all", "All"]] as const;
type Tab = (typeof TABS)[number][0];

const summary = (o: Row) => (o.items as Row[]).map((i) => `${i.product_name}${i.quantity > 1 ? ` x${i.quantity}` : ""}`).join(", ");
const pill = (o: Row) => <Pill tone={STATUS[o.status]?.[1]}>{STATUS[o.status]?.[0] ?? o.status}</Pill>;

/** Just the slip on paper: everything else is hidden by the print styles. */
function Slip({ order }: { order: Row }) {
  return (
    <div className="slip">
      <h1>Order {order.order_number}</h1>
      <p>{order.customer_name}<br />{order.customer_email}<br />{order.customer_phone}</p>
      <table>
        <thead><tr><th>Item</th><th>Size</th><th>Colour</th><th>How many</th></tr></thead>
        <tbody>{(order.items as Row[]).map((i) => <tr key={i.id}><td>{i.product_name}</td><td>{i.size}</td><td>{i.color}</td><td>{i.quantity}</td></tr>)}</tbody>
      </table>
      {order.notes && <p>Note: {order.notes}</p>}
    </div>
  );
}

function Order({ order, onClose }: { order: Row; onClose: () => void }) {
  const mark = (status: string) => () => send("PATCH", `store/orders/${order.id}`, { status });
  const wide = { className: "btn wide" };
  return (
    <Detail title={`Order ${order.order_number}`} pill={pill(order)} sub={whenTime(order.created_at)} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {(order.items as Row[]).map((i) => (
          <div key={i.id} style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <span className="thumb" style={{ width: 52, height: 52, borderRadius: 10 }}><Icon name="box" size={20} /></span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>{i.product_name}</div>
              <div className="subtle" style={{ fontSize: 12 }}>{[i.size, i.color, i.quantity > 1 && `${i.quantity} of them`].filter(Boolean).join(", ")}</div>
            </div>
            <span>{money(i.unit_price_pennies * i.quantity)}</span>
          </div>
        ))}
        <div style={{ display: "flex", borderTop: "0.5px solid var(--sep)", paddingTop: 12, fontWeight: 700 }}>
          <span style={{ flex: 1 }}>{order.status === "pending" ? "To pay" : "Paid"}</span>{money(order.total_pennies)}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h3>Who it's for</h3>
        <Facts rows={[["Name", order.customer_name], ["Email", order.customer_email], ["Phone", order.customer_phone], ["Getting it", order.fulfillment_method === "collection" || !order.fulfillment_method ? "Collecting at church" : order.fulfillment_method], ["Note", order.notes]]} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {order.status === "paid" && <Do label="Mark as sent" className="btn primary wide" run={mark("fulfilled")} />}
        {order.status === "fulfilled" && <Do label="Put back to send" {...wide} run={mark("paid")} />}
        <button {...wide} onClick={() => window.print()}>Print packing slip</button>
        {order.customer_email && <button {...wide} onClick={() => void openExternal(`mailto:${encodeURIComponent(order.customer_email)}`)}>Email {String(order.customer_name ?? "them").split(" ")[0]}</button>}
        {(order.status === "paid" || order.status === "fulfilled") && (
          <Ask label="Mark as refunded" className="btn danger-text wide" title={`Mark order ${order.order_number} as refunded?`} text="This only records it. Send the money back in Stripe first." action="Mark as refunded" run={() => send("PATCH", `store/orders/${order.id}`, { status: "refunded" }, ["removing", "mark an order as refunded"])} />
        )}
        {order.status === "pending" && <Ask label="Cancel order" className="btn danger-text wide" title={`Cancel order ${order.order_number}?`} action="Cancel order" run={mark("cancelled")} />}
      </div>
      <Slip order={order} />
    </Detail>
  );
}

export function Orders({ id }: { id?: string }) {
  const orders = useSite<Row[]>("store/orders", 5 * 60_000);
  const [tab, setTab] = useState<Tab>(id ? "all" : "paid");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string | null | undefined>(id);
  const all = orders.data ?? [];
  const q = query.trim().toLowerCase();
  const rows = all.filter((o) => (q ? `${o.order_number} ${o.customer_name} ${o.customer_email} ${summary(o)}`.toLowerCase().includes(q) : tab === "all" || o.status === tab));
  const order = all.find((o) => o.id === chosen);
  const waiting = all.filter((o) => o.status === "paid").length;

  return (
    <>
      <PageHeader title="Orders" sub={orders.data ? (waiting ? `${waiting} to send` : "All sent") : undefined}>
        <Seg label="Show" value={q ? ("" as Tab) : tab} options={TABS.map((t) => [...t] as [Tab, string])} onChange={(t) => { setQuery(""); setTab(t); }} />
        <SearchBox label="Search orders" value={query} onChange={setQuery} />
      </PageHeader>
      <div className="split">
        <div className="scroll">
          {orders.isLoading && <Loading />}
          {orders.error && <div style={{ padding: 24 }}><ErrorNote error={orders.error} /></div>}
          {rows.length > 0 && (
            <Table
              rows={rows}
              id={(o) => o.id}
              selected={chosen}
              onPick={setChosen}
              columns={[
                { label: "Order", width: "16%", cell: (o) => o.order_number },
                { label: "Who", width: "23%", cell: (o) => <>{o.customer_name}<div className="subtle" style={{ fontSize: 12 }}>{whenTime(o.created_at)}</div></> },
                { label: "What", cell: summary },
                { label: "Total", width: "13%", right: true, cell: (o) => money(o.total_pennies) },
                { label: "Status", width: "17%", cell: pill },
              ]}
            />
          )}
          {orders.data && rows.length === 0 && <Empty title={q ? "Nothing matches" : tab === "paid" ? "Nothing to send" : "No orders here"} sub={q || tab !== "paid" ? undefined : "New orders show up as soon as they're paid."} />}
        </div>
        {order && <Order key={order.id} order={order} onClose={() => setChosen(null)} />}
      </div>
    </>
  );
}
