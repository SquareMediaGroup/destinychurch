// Sermons: who spoke, the series people can browse, and audio for the podcast.
// The videos themselves come from YouTube.

import { useState } from "react";
import { Form, useFilePick } from "@/components/form";
import { Icon } from "@/components/Icon";
import { Ask, day, Detail, Do, Facts, SearchBox, Table } from "@/components/kit";
import { Empty, ErrorNote, Loading, PageHeader, Seg } from "@/components/ui";
import { fileSize } from "@/lib/format";
import { openExternal } from "@/lib/native";
import { queryClient } from "@/lib/queryClient";
import { send, upload, usePublic, useSite, type Row } from "@/lib/site";

const refresh = () => queryClient.invalidateQueries({ queryKey: ["public"] });
/** The website keeps its list for up to 15 minutes, so show the new name here straight away. */
const named = (id: string, speaker: string) => queryClient.setQueryData<{ videos: Row[] }>(["public", "sermons"], (d) => d && { ...d, videos: d.videos.map((v) => (v.id === id ? { ...v, speaker } : v)) });

export function Sermons({ id }: { id?: string }) {
  const [tab, setTab] = useState<"videos" | "series">("videos");
  const [query, setQuery] = useState(id ?? "");
  const [chosen, setChosen] = useState<string | null>(null);
  const [audio, setAudio] = useState<File | null>(null);
  const videos = usePublic<{ videos: Row[] }>("sermons");
  const series = useSite<Row[]>(tab === "series" ? "sermons/series" : null);
  const picker = useFilePick(async (f) => { setChosen("audio"); setAudio(f); }, ".mp3,.wav,.m4a,audio/*");
  const q = query.trim().toLowerCase();
  const rows = (videos.data?.videos ?? []).filter((v) => !q || `${v.title} ${v.speaker ?? ""} ${v.id}`.toLowerCase().includes(q));
  const video = videos.data?.videos.find((v) => v.id === chosen);
  const error = tab === "videos" ? videos.error : series.error;
  return (
    <>
      <PageHeader title="Sermons" sub="From the church's YouTube channel">
        <Seg label="Show" value={tab} options={[["videos", "Sermons"], ["series", "Series"]] as const} onChange={(t) => { setTab(t); setChosen(null); }} />
        {tab === "videos" && <SearchBox label="Search sermons" value={query} onChange={setQuery} />}
        {picker.input}
        {tab === "videos" ? <button className="btn primary" onClick={picker.pick}>Add to the podcast</button> : <button className="btn primary" onClick={() => setChosen("series")}>Add a series</button>}
      </PageHeader>
      <div className="split">
        <div className="scroll">
          {(tab === "videos" ? videos : series).isLoading && <Loading />}
          {error && <div style={{ padding: 24 }}><ErrorNote error={error} /></div>}
          {tab === "videos" && rows.length > 0 && <Table rows={rows} id={(v) => v.id} selected={chosen} onPick={setChosen} columns={[
            { label: "Sermon", cell: (v) => <span style={{ display: "flex", alignItems: "center", gap: 12 }}><img className="thumb" style={{ width: 72, height: 42 }} src={v.thumbnailUrl} alt="" />{v.title}</span> },
            { label: "Speaker", width: "22%", cell: (v) => v.speaker ?? <span className="subtle">Not known</span> },
            { label: "Date", width: "16%", cell: (v) => day(v.publishedAt) },
          ]} />}
          {tab === "videos" && videos.data && rows.length === 0 && <Empty title="Nothing matches" />}
          {tab === "series" && series.data && (series.data.length ? <Table rows={series.data} id={(s) => s.playlistId} columns={[
            { label: "Series", cell: (s) => s.snippet?.title ?? "This playlist can't be found on YouTube" },
            { label: "", width: "32%", right: true, cell: (s) => <span style={{ display: "inline-flex", gap: 8 }}><button className="btn sm" onClick={() => void openExternal(`https://www.youtube.com/playlist?list=${encodeURIComponent(s.playlistId)}`)}>Open on YouTube</button><Ask label="Remove" className="btn sm danger-text" title={`Remove ${s.snippet?.title ?? "this series"}?`} text="It stops showing on the website. The playlist stays on YouTube." run={() => send("DELETE", `sermons/series/${encodeURIComponent(s.playlistId)}`, undefined, ["removing", "remove a series"])} /></span> },
          ]} /> : <Empty title="No series yet" />)}
        </div>
        {video && (
          <Detail key={video.id} title={video.title} sub={day(video.publishedAt)} onClose={() => setChosen(null)}>
            <img className="pic" src={video.thumbnailUrl} alt="" />
            <Form key={video.speaker} action="Save speaker" initial={{ speaker: video.speaker }} fields={[{ key: "speaker", label: "Speaker", required: true, hint: "Changes it everywhere, including the app. That can take 15 minutes." }]} onSave={async (v) => { await send("POST", "sermons/speaker", { video_id: video.id, speaker: v.speaker }); named(video.id, v.speaker); }} />
            <Ask label="Undo a correction" className="btn" title="Go back to the name YouTube gives?" text="Any name typed here is forgotten. The list can take 15 minutes to change." action="Go back" run={() => send("DELETE", "sermons/speaker", { video_id: video.id })} />
            <button className="btn" onClick={() => void openExternal(video.youtubeUrl)}>Open on YouTube</button>
          </Detail>
        )}
        {chosen === "series" && (
          <Detail title="Add a series" onClose={() => setChosen(null)}>
            <Form action="Add series" initial={{}} onCancel={() => setChosen(null)} fields={[{ key: "input", label: "YouTube playlist", required: true, placeholder: "https://youtube.com/playlist?list=…", hint: "It has to be public." }]} onSave={async (v) => { await send("POST", "sermons/series", v); setChosen(null); }} />
          </Detail>
        )}
        {chosen === "audio" && audio && (
          <Detail title="Add to the podcast" onClose={() => setChosen(null)}>
            <div className="strip"><Icon name="music" /><span style={{ flex: 1 }} className="ellipsis">{audio.name}</span><span className="subtle">{fileSize(audio.size)}</span></div>
            <p className="note">It goes out to everyone who follows the podcast as soon as it's sent.</p>
            <Form action="Publish to the podcast" initial={{ title: audio.name.replace(/\.[^.]+$/, "") }} onCancel={() => setChosen(null)} fields={[
              { key: "title", label: "Title", required: true },
              { key: "speaker", label: "Speaker" },
              { key: "notes", label: "About it", type: "area", rows: 4 },
              { key: "youtubeVideoId", label: "The same sermon on YouTube", type: "select", options: (videos.data?.videos ?? []).slice(0, 40).map((v) => [v.id, v.title]) },
            ]} onSave={async (v) => { await upload("sermons/upload", audio, Object.fromEntries(Object.entries(v).filter(([, x]) => x).map(([k, x]) => [k, String(x)]))); await refresh(); setChosen(null); }} />
          </Detail>
        )}
        {!chosen && tab === "videos" && (
          <aside className="detail" aria-label="Speakers">
            <h3>Speakers</h3>
            <p className="muted" style={{ lineHeight: "19px" }}>Names are worked out from each video. Choose a sermon to correct one, or check the ones without a name again. That can take a few minutes.</p>
            <Facts rows={[["Without a speaker", String((videos.data?.videos ?? []).filter((v) => !v.speaker).length)]]} />
            <div><Do label="Check speakers again" run={async () => { await send("POST", "sermons/review-speakers", { force: false }); await refresh(); }} /></div>
          </aside>
        )}
      </div>
    </>
  );
}
