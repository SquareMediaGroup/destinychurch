// Real Motion: an example vertical social video (1080x1920, ~20 s) built from photos, not a product:
// an event announcement. Same house motion as the promo, different material. Copy it, then swap in
// real photos (public/social/*.jpg), the words, the logo (public/social/logo-white.svg) and the date.
//
// Story: hook over a photo → what it is → a quote from someone who came last time → the details →
// logo and call to action. Captions sit in the lower middle, clear of the app's buttons.
import React from "react";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { AbsoluteFill } from "remotion";
import { C, F, FPS } from "./theme";
import { Body, Enter, Exit, Headline, Kicker, Page, Stagger } from "./motion";
import { KenBurns, LogoReveal, LowerThird, QuoteCard, Scrim } from "./media";

const X = 8;

/** Type set for the 9:16 frame: big, left-aligned, in the middle third where thumbs don't cover it. */
const Stack: React.FC<{ children: React.ReactNode; top?: number }> = ({ children, top = 760 }) => (
  <AbsoluteFill style={{ padding: `${top}px 80px 0`, display: "flex", flexDirection: "column", gap: 26 }}>{children}</AbsoluteFill>
);

const Hook: React.FC = () => (
  <AbsoluteFill>
    <KenBurns src="social/crowd.jpg" from={1.05} to={1.14} y={0.4} />
    <Scrim from="bottom" strength={0.75} />
    <Exit>
      <Stack top={1060}>
        <Kicker color={C.white}>Saturday 12 July</Kicker>
        <Headline text="One night. Every team." size={118} align="left" color={C.white} accent={["Every"]} />
      </Stack>
    </Exit>
  </AbsoluteFill>
);

const What: React.FC = () => (
  <Page bg={C.white}>
    <Exit>
      <Stack top={640}>
        <Kicker>Summer Showcase</Kicker>
        <Headline text="Music, food and the year's best work." size={96} align="left" />
        <Body delay={26} align="left" size={42} maxWidth={900}>
          Free entry. Bring everyone.
        </Body>
      </Stack>
    </Exit>
  </Page>
);

const Voice: React.FC = () => (
  <AbsoluteFill>
    <KenBurns src="social/person.jpg" from={1.08} to={1.02} x={0.5} y={0.35} />
    <Scrim from="bottom" strength={0.8} />
    <Exit>
      <LowerThird name="Jordan Ellis" role="Came last year" delay={10} style={{ bottom: 520, left: 80 }} />
      <AbsoluteFill style={{ top: 1500 }}>
        <Enter delay={30}>
          <div style={{ padding: "0 80px", fontFamily: F.display, fontWeight: 700, fontSize: 58, lineHeight: 1.15, color: C.white }}>“The best night of the year, hands down.”</div>
        </Enter>
      </AbsoluteFill>
    </Exit>
  </AbsoluteFill>
);

const Details: React.FC = () => {
  const row = (k: string, v: string) => (
    <div style={{ width: 920, display: "flex", justifyContent: "space-between", padding: "30px 0", borderBottom: "2px solid rgba(0,0,0,0.08)", fontFamily: F.body, fontSize: 46 }}>
      <span style={{ color: C.muted }}>{k}</span>
      <span style={{ color: C.ink, fontWeight: 700 }}>{v}</span>
    </div>
  );
  return (
    <Page>
      <Exit>
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", flexDirection: "column", gap: 40 }}>
          <Headline text="The details." size={110} />
          <Stagger delay={18} every={7} style={{ flexDirection: "column", gap: 0 }}>
            {[row("When", "Sat 12 July, 6pm"), row("Where", "The Main Hall"), row("Cost", "Free")]}
          </Stagger>
        </AbsoluteFill>
      </Exit>
    </Page>
  );
};

const End: React.FC = () => (
  <Page bg={C.dark}>
    <LogoReveal src="social/logo-white.svg" width={560} line="acme.com/showcase" lineColor="rgba(255,255,255,0.75)" />
  </Page>
);

const Quote: React.FC = () => (
  <Page bg={C.white}>
    <Exit>
      <QuoteCard quote="Come for the music, stay for the people." by="Sam Taylor" role="Organiser" size={84} />
    </Exit>
  </Page>
);

export const SOCIAL_SCENES: [string, number, React.ReactNode][] = [
  ["Hook", 3.2, <Hook key="hook" />],
  ["What", 3.6, <What key="what" />],
  ["Voice", 4, <Voice key="voice" />],
  ["Quote", 3.4, <Quote key="quote" />],
  ["Details", 3.8, <Details key="details" />],
  ["End", 3, <End key="end" />],
];

export const EXAMPLE_SOCIAL_FRAMES = SOCIAL_SCENES.reduce((t, [, s]) => t + Math.round(s * FPS), 0) - X * (SOCIAL_SCENES.length - 1);

/** Register as <Composition id="ExampleSocial" component={ExampleSocial} durationInFrames={EXAMPLE_SOCIAL_FRAMES} fps={30} width={1080} height={1920} />. */
export const ExampleSocial: React.FC = () => (
  <AbsoluteFill style={{ background: C.page }}>
    <TransitionSeries>
      {SOCIAL_SCENES.flatMap(([name, seconds, el], i) => [
        ...(i ? [<TransitionSeries.Transition key={`t${i}`} presentation={fade()} timing={linearTiming({ durationInFrames: X })} />] : []),
        <TransitionSeries.Sequence key={name} name={name} durationInFrames={Math.round(seconds * FPS)}>
          {el}
        </TransitionSeries.Sequence>,
      ])}
    </TransitionSeries>
  </AbsoluteFill>
);
