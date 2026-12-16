// The links page on a phone, drawn with the website's own stylesheet and
// theme code, so it looks as the page will. Nothing in it can be clicked.

import type { CSSProperties } from "react";
import "@web/components/links/links.css";
import { parseTheme, themeToCssVars } from "@web/lib/linkPages/theme";
import { Symbol } from "@/components/Symbol";
import type { Row } from "@/lib/site";
import { BLOCKS } from "@/features/website/linkBlocks";

const SOCIAL_ICON: Record<string, string> = { email: "mail", phone: "call" };

function Block({ b }: { b: Row }) {
  const d = b.data;
  if (b.type === "link") {
    const featured = d.style === "featured";
    const words = <span className="lp-btn-body"><span className="lp-btn-title">{d.title || "Button text"}</span>{d.subtitle && <span className="lp-btn-sub">{d.subtitle}</span>}</span>;
    const arrow = <Symbol className="lp-btn-arrow" name={d.open === "new" ? "open_in_new" : "arrow_forward"} />;
    return (
      <a className="lp-btn" data-variant={featured ? "featured" : "button"} data-highlight={d.highlight} {...(d.align !== "theme" ? { "data-align": d.align } : {})} style={{ ...(d.bg ? { "--lp-btn-bg": d.bg } : {}), ...(d.color ? { "--lp-btn-text": d.color } : {}) } as CSSProperties}>
        <span className="lp-btn-fill" />
        {featured ? (
          <>
            {d.thumbnail ? <img className="lp-btn-art" src={d.thumbnail} alt="" /> : <span className="lp-btn-art-fallback"><Symbol name={d.icon || "link"} /></span>}
            <span className="lp-btn-caption">{words}{arrow}</span>
          </>
        ) : (
          <>{d.thumbnail ? <img className="lp-btn-thumb" src={d.thumbnail} alt="" /> : d.hideIcon ? null : <Symbol className="lp-btn-icon" name={d.icon} />}{words}{arrow}</>
        )}
      </a>
    );
  }
  if (b.type === "header") return <h2 className="lp-heading" data-size={d.size} data-align={d.align} style={d.color ? { color: d.color } : undefined}>{d.text || "Heading"}</h2>;
  if (b.type === "text") return <p className="lp-text" data-align={d.align}>{d.body || "Your text"}</p>;
  if (b.type === "image" && d.url) return <div className="lp-image" data-aspect={d.aspect}><img src={d.url} alt={d.alt} /></div>;
  if (b.type === "divider") return <hr className="lp-divider" data-style={d.style} />;
  const what = b.type === "event" ? (d.mode === "single" ? d.event_name || "An event" : `The next ${d.count} events`) : d.title || BLOCKS[b.type]?.label;
  return <div style={{ border: "1px dashed currentColor", borderRadius: 14, padding: "18px 14px", textAlign: "center", fontSize: 13, opacity: 0.75 }}>{what}</div>;
}

export function LinkPreview({ page, blocks }: { page: Row; blocks: Row[] }) {
  const theme = parseTheme(page.theme);
  const bg = theme.background;
  const media = bg.type === "image" || bg.type === "video" ? bg.imageUrl : "";
  const cover = theme.layout.style === "hero" ? theme.layout.coverUrl : "";
  const photo = theme.avatar.shape !== "hidden" ? page.avatar_url : "";
  const now = Date.now();
  const showing = blocks.filter((b) => b.active && (!b.starts_at || Date.parse(b.starts_at) <= now) && (!b.ends_at || Date.parse(b.ends_at) > now));
  const socials = ((page.socials ?? []) as Row[]).length > 0 && (
    <div className="lp-socials" data-position={page.socials_position}>{(page.socials as Row[]).map((s, i) => <span key={i} className="lp-social"><Symbol name={SOCIAL_ICON[s.platform] ?? "language"} /></span>)}</div>
  );
  return (
    <div className="phone" role="img" aria-label="How the page looks on a phone">
      <div className="scroll">
        <div
          className="lp-root"
          style={{ ...themeToCssVars(theme), fontSize: 16 } as CSSProperties}
          data-btn={theme.button.style} data-hover={theme.button.hover} data-align={theme.button.align} data-radius={theme.button.radius} data-links={theme.layout.links}
          data-layout={cover ? "hero" : "classic"} data-entrance="false" data-size={theme.button.size} data-spacing={theme.button.spacing} data-width={theme.layout.width}
          data-pattern={bg.pattern} data-icons={String(theme.button.showIcons)} data-arrows={String(theme.button.showArrows)} data-profile-align={theme.profile.align}
          data-title-size={theme.profile.titleSize} data-uppercase={String(theme.profile.uppercase)} data-social-style={theme.socials.style} data-social-size={theme.socials.size}
          data-avatar-size={theme.avatar.size} data-avatar-ring={String(theme.avatar.ring)} data-preview="true"
        >
          <div className="lp-bg">
            {media && <img className="lp-bg-media" src={media} alt="" />}
            {media && bg.overlay > 0 && <div className="lp-bg-overlay" />}
            {bg.glow && <div className="lp-bg-glow" />}
            {bg.pattern !== "none" && <div className="lp-bg-pattern" />}
          </div>
          <div className="lp-main">
            {cover && <div className="lp-cover"><img src={cover} alt="" /></div>}
            <header className="lp-profile">
              {photo && <img className="lp-avatar" data-shape={theme.avatar.shape} src={photo} alt="" />}
              {page.title && <h1 className="lp-title">{page.title}</h1>}
              {page.bio && <p className="lp-bio">{page.bio}</p>}
              {page.socials_position === "top" && socials}
              {theme.profile.showRule && !photo && !socials && <div className="lp-rule" />}
            </header>
            <div className="lp-blocks">{showing.map((b) => <div key={b.id}><Block b={b} /></div>)}</div>
            {page.socials_position === "bottom" && socials}
            {theme.layout.showFooter && <footer className="lp-footer"><span>Destiny Church Tees Valley</span><a>Visit the full website <Symbol name="arrow_forward" size={16} /></a></footer>}
          </div>
        </div>
      </div>
    </div>
  );
}
