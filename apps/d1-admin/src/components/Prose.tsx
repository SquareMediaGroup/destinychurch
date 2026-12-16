// Writing for a page: the website's own HTML, edited as it reads.
//
// The website's editor has blocks the app can't build (event cards, buttons
// and so on). They're kept exactly as they are, shown as boxes, and can be
// moved over or deleted but not changed here.

import { useEffect, useRef, useState } from "react";
import { useFilePick } from "@/components/form";
import { Icon } from "@/components/Icon";
import { ErrorNote } from "@/components/ui";
import { upload } from "@/lib/site";

const BAR: [label: string, show: string, command: string, value?: string][] = [
  ["Bold", "B", "bold"],
  ["Italic", "I", "italic"],
  ["Heading", "Heading", "formatBlock", "h2"],
  ["Small heading", "Small heading", "formatBlock", "h3"],
  ["Normal text", "Text", "formatBlock", "p"],
  ["Bullet list", "List", "insertUnorderedList"],
  ["Numbered list", "1. 2. 3.", "insertOrderedList"],
  ["Quote", "Quote", "formatBlock", "blockquote"],
];

/** `start` is read once: give it a new `key` to show something else. */
export function Prose({ start, onChange }: { start: string; onChange: (html: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const spot = useRef<Range | null>(null);
  const [link, setLink] = useState<string | null>(null);

  useEffect(() => {
    const el = ref.current!;
    el.innerHTML = start;
    for (const block of el.querySelectorAll<HTMLElement>("[data-block], [data-html-embed]")) block.contentEditable = "false";
    document.execCommand("defaultParagraphSeparator", false, "p");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- typing must not reload it
  }, []);

  const changed = () => {
    const copy = ref.current!.cloneNode(true) as HTMLElement;
    for (const block of copy.querySelectorAll("[data-block], [data-html-embed]")) block.removeAttribute("contenteditable");
    onChange(copy.innerHTML);
  };
  const keepSpot = () => {
    const sel = window.getSelection();
    if (sel?.rangeCount && ref.current?.contains(sel.anchorNode)) spot.current = sel.getRangeAt(0).cloneRange();
  };
  const backToSpot = () => {
    ref.current?.focus();
    if (!spot.current) return;
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(spot.current);
  };
  const run = (command: string, value?: string) => {
    document.execCommand(command, false, value);
    changed();
  };
  const picture = useFilePick(async (file) => {
    const { url } = await upload("posts/upload", file);
    backToSpot();
    run("insertImage", url);
  });

  return (
    <div>
      <div className="prose-bar" role="toolbar" aria-label="Formatting">
        {BAR.map(([label, show, command, value]) => (
          <button key={label} type="button" aria-label={label} title={label} onMouseDown={(e) => e.preventDefault()} onClick={() => run(command, value)} style={{ fontWeight: show === "B" ? 700 : undefined, fontStyle: show === "I" ? "italic" : undefined }}>{show}</button>
        ))}
        <button type="button" aria-label="Link" title="Link" onMouseDown={(e) => e.preventDefault()} onClick={() => { keepSpot(); setLink(""); }}><Icon name="link" size={15} /></button>
        <button type="button" aria-label="Picture" title="Picture" disabled={picture.busy} onMouseDown={(e) => e.preventDefault()} onClick={() => { keepSpot(); picture.pick(); }}><Icon name="image" size={15} /></button>
        {picture.input}
      </div>
      {link !== null && (
        <div style={{ display: "flex", gap: 8, padding: 8, borderLeft: "0.5px solid var(--sep)", borderRight: "0.5px solid var(--sep)" }}>
          <input className="input" autoFocus aria-label="Web address" placeholder="https://… or /whats-on" value={link} onChange={(e) => setLink(e.target.value)} />
          <button type="button" className="btn" disabled={!/^(https?:\/\/|\/|mailto:|tel:|#)\S+$/.test(link.trim())} onClick={() => { backToSpot(); run("createLink", link.trim()); setLink(null); }}>Add link</button>
          <button type="button" className="btn" onClick={() => setLink(null)}>Cancel</button>
        </div>
      )}
      <div
        ref={ref}
        className="prose"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Page text"
        onInput={changed}
        onPaste={(e) => {
          // Plain text only, so styling from elsewhere doesn't follow it in.
          e.preventDefault();
          run("insertText", e.clipboardData.getData("text/plain"));
        }}
        onDrop={(e) => e.preventDefault()}
      />
      <ErrorNote error={picture.error} />
    </div>
  );
}
