import "@fontsource-variable/geist";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Icon } from "./icons.tsx";
import { act, ask, bridge, useProblem, useTime, useView } from "./lib/bridge.ts";
import { minutes } from "./lib/time.ts";
import type { Station, View } from "./lib/types.ts";
import { Hold, stationName, TopBar, type Tab } from "./parts.tsx";
import { Cues } from "./screens/Cues.tsx";
import { Lead } from "./screens/Lead.tsx";
import { Order } from "./screens/Order.tsx";
import { Setup } from "./screens/Setup.tsx";
import { ChooseStation, FirstRun } from "./screens/Start.tsx";
import { StationScreen } from "./screens/StationScreen.tsx";
import "./styles.css";

/** The Tech Lead's computer has gone quiet. */
function LinkDown({ view, t }: { view: View; t: number }) {
  // The link's time is this computer's own, so take the clock's offset back off.
  const quiet = (t - view.offset_ms - view.link.since_ms) / 1000;
  if (view.role !== "follow" || view.link.up || quiet < 3) return null;
  const stopped = !view.link.problem || view.link.problem.includes("isn't answering");
  return (
    <div className="strip act" role="alert">
      <Icon name="warn" className="act" size={22} />
      <div className="grow">
        <div className="strong">{stopped ? `The Tech Lead's computer stopped answering ${minutes(quiet)} ago` : view.link.problem}</div>
        <div className="soft small">{stopped && (view.can_take_over ? "If it isn't coming back, take over here. Go moves to this computer." : "This screen keeps its own copy of the plan and the clock. If it isn't coming back, press Take over on the Screen computer.")}</div>
      </div>
      {view.can_take_over && <Hold onHeld={() => void ask({ ask: "take_over" })}>Hold to take over</Hold>}
    </div>
  );
}

function CallStrip({ view, station }: { view: View; station: Station }) {
  const call = view.booth.call;
  if (!call || station === "lead" || call.seen.includes(station)) return null;
  return <div className="call" role="alert"><b>{call.text}</b><button type="button" className="btn big" onClick={() => act({ do: "seen_call", station })}><Icon name="tick" />Got it</button></div>;
}

function Booth({ view }: { view: View }) {
  const t = useTime(view.offset_ms);
  const clock = view.role === "clock";
  const station = view.station;
  const [choosing, setChoosing] = useState(false);
  const [tab, setTab] = useState("live");
  useEffect(() => setTab("live"), [clock, station]);
  if (!station || choosing) return <ChooseStation view={view} close={() => setChoosing(false)} />;
  // After a take-over the Screen computer has the Tech Lead's screen and its own.
  const both = clock && station !== "lead";
  const tabs: Tab[] = [
    { id: "live", name: clock ? "Live" : stationName(station) },
    ...(both ? [{ id: "station", name: stationName(station) }] : []),
    { id: "order", name: "Running order" },
    { id: "cues", name: "Cues" },
    ...(clock ? [{ id: "setup", name: "Setup" }] : []),
  ];
  return (
    <div className="frame">
      <TopBar view={view} t={t} tabs={tabs} tab={tab} onTab={setTab} onStation={() => setChoosing(true)} />
      <LinkDown view={view} t={t} />
      <CallStrip view={view} station={station} />
      {clock && !view.booth.plan && tab !== "setup" && <div className="strip soon"><Icon name="warn" className="soon" /><span className="grow">{view.source.problem ?? (view.source.connected ? "Reading the plan from ChurchSuite." : "There is no plan yet. Paste its ChurchSuite link in Setup.")}</span><button type="button" className="btn main" onClick={() => setTab("setup")}>Open Setup</button></div>}
      {tab === "order" ? <Order view={view} t={t} lead={clock} done={() => setTab("live")} />
        : tab === "cues" ? <Cues view={view} station={station} lead={clock} />
        : tab === "setup" && clock ? <Setup view={view} t={t} />
        : clock && tab !== "station" ? <Lead view={view} t={t} openOrder={() => setTab("order")} />
        : <StationScreen view={view} station={station} t={t} />}
    </div>
  );
}

function App() {
  const view = useView();
  const [problem, clear] = useProblem();
  const [closing, setClosing] = useState(false);
  useEffect(() => void bridge.onClosing(() => setClosing(true)), []);
  return (
    <>
      {!view ? null : view.role === "new" ? <FirstRun view={view} /> : <Booth view={view} />}
      {problem && <div className="toast" role="alert"><span className="grow">{problem}</span><button type="button" className="btn" onClick={clear}>OK</button></div>}
      {closing && (
        <div className="over" role="dialog" aria-modal="true" aria-label="Close during the service?"><div>
          <h2>Close during the service?</h2><p className="soft">This computer runs the clock. If it closes, every station loses Go until the Screen computer takes over.</p>
          <div className="row"><button type="button" className="btn main big grow" autoFocus onClick={() => setClosing(false)}>Keep it open</button><Hold onHeld={() => bridge.closeAnyway()}>Hold to close</Hold></div>
        </div></div>
      )}
    </>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
