//! Works out where in a song the singer is, and when to change the slide.
//!
//! It never types what it hears: it already knows the words, so a badly heard
//! line is still found in the right place. What it hears decides only which
//! slide of the song that is open should be up.

use std::time::Duration;

/// How far ahead of the last word to move, so the next line is there to read.
const EARLY: f64 = 0.5;
/// After any move, by it or by a person, leave things alone this long.
const SETTLE: f64 = 1.5;

/// A word, and when it began, in seconds on any steady clock.
#[derive(Debug, Clone, PartialEq)]
pub struct Heard {
    pub word: String,
    pub at: f64,
}

pub fn words(text: &str) -> Vec<String> {
    text.to_lowercase().replace(['’', '\''], "").split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).map(String::from).collect()
}

/// 1 the same, 0 nothing like. Small common words count for less: every song
/// has "the" and "you" on every slide.
fn like(a: &str, b: &str) -> f64 {
    const SMALL: [&str; 24] = ["a", "the", "and", "i", "you", "your", "my", "me", "to", "of", "in", "is", "oh", "ooh", "we", "it", "for", "be", "on", "that", "so", "all", "are", "with"];
    let worth = if SMALL.contains(&b) { 0.5 } else { 1.0 };
    if a == b {
        return worth;
    }
    let (x, y): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    let most = x.len().max(y.len());
    if most < 4 {
        return 0.0;
    }
    let mut row: Vec<usize> = (0..=y.len()).collect();
    for (i, c) in x.iter().enumerate() {
        let mut before = row[0];
        row[0] = i + 1;
        for j in 0..y.len() {
            let swap = before + usize::from(*c != y[j]);
            before = row[j + 1];
            row[j + 1] = swap.min(row[j] + 1).min(row[j + 1] + 1);
        }
    }
    let same = 1.0 - row[y.len()] as f64 / most as f64;
    if same >= 0.65 { worth * 0.7 } else { 0.0 }
}

#[derive(Debug, Clone, Default)]
pub struct Follower {
    /// Every word of the song with its slide, in order.
    song: Vec<(String, usize)>,
    slides: usize,
    at: usize,
    moved: f64,
    /// Words a second, from what has been sung.
    pace: f64,
    /// Somewhere else it may have jumped to, and for how many looks running.
    elsewhere: Option<(usize, u8)>,
    /// The last place found, for showing.
    pub place: Option<(usize, f64)>,
}

impl Follower {
    pub fn new(slides: &[String]) -> Follower {
        let song = slides.iter().enumerate().flat_map(|(n, s)| words(s).into_iter().map(move |w| (w, n))).collect();
        Follower { song, slides: slides.len(), pace: 2.0, moved: f64::MIN, ..Default::default() }
    }

    /// A slide went up, whoever did it. A person always wins: it carries on
    /// from wherever they put it.
    pub fn moved(&mut self, slide: usize, now: f64) {
        if slide != self.at || self.moved == f64::MIN {
            (self.at, self.moved, self.elsewhere) = (slide, now, None);
        }
    }

    /// Looks at the last few seconds of words, oldest first, and says which
    /// slide to change to, if any.
    pub fn hear(&mut self, heard: &[Heard], now: f64) -> Option<usize> {
        self.place = None;
        // The last line's words don't count towards this slide.
        let fresh: Vec<&Heard> = heard.iter().filter(|h| h.at > self.moved - EARLY && now - h.at < 7.0).collect();
        let (score, place, when) = self.find(&fresh[fresh.len().saturating_sub(10)..])?;
        let slide = self.song[place].1;
        self.learn_pace(&fresh);
        if score < 1.6 {
            return None;
        }
        self.place = Some((slide, score));
        if now - self.moved < SETTLE {
            return None;
        }
        let next = self.at + 1;
        // The next slide with words on it. Empty ones are for playing, not singing.
        let sung_next = self.song.iter().map(|w| w.1).find(|n| *n > self.at);
        if slide == self.at {
            self.elsewhere = None;
            let first = self.song.iter().position(|w| w.1 == slide)?;
            let end = self.song.iter().rposition(|w| w.1 == slide)?;
            // Not on the strength of a line that comes round twice.
            if next >= self.slides || (place - first) * 2 < end - first {
                return None;
            }
            // When the last word will have been sung.
            let done = when + (end - place + 1) as f64 / self.pace;
            return (done - now <= EARLY).then_some(next);
        }
        if Some(slide) == sung_next && score >= 1.8 {
            return Some(slide);
        }
        // A repeat, or a verse left out. Anything that far away has to be
        // clearer, and heard twice.
        if score < 3.0 {
            self.elsewhere = None;
            return None;
        }
        let times = self.elsewhere.filter(|e| e.0 == slide).map_or(1, |e| e.1 + 1);
        self.elsewhere = Some((slide, times));
        (times >= 2).then_some(slide)
    }

    /// Where the last words heard fit best: how well, which word, and when it
    /// was sung.
    fn find(&self, heard: &[&Heard]) -> Option<(f64, usize, f64)> {
        let n = self.song.len();
        if heard.is_empty() || n == 0 {
            return None;
        }
        let near = |slide: usize| if slide == self.at { 0.5 } else if slide == self.at + 1 { 0.4 } else if slide > self.at { 0.0 } else { -0.2 };
        let mut best: Option<(f64, usize, f64)> = None;
        let mut row = vec![0.0f64; n + 1];
        for (i, h) in heard.iter().enumerate() {
            let mut before = 0.0;
            for j in 1..=n {
                let same = like(&h.word, &self.song[j - 1].0);
                // A wrong word costs a little, a missed or made-up one less.
                let straight = before + if same > 0.0 { same } else { -0.45 };
                before = row[j];
                let here = straight.max(row[j] - 0.35).max(row[j - 1] - 0.35).max(0.0);
                row[j] = here;
                // Only a place reached by a real match, and not long ago.
                if same > 0.0 && here > 0.0 {
                    let s = here + near(self.song[j - 1].1) - (heard.len() - 1 - i) as f64 * 0.3;
                    if best.is_none_or(|b| s > b.0) {
                        best = Some((s, j - 1, h.at));
                    }
                }
            }
        }
        best
    }

    fn learn_pace(&mut self, heard: &[&Heard]) {
        if let (Some(a), Some(b)) = (heard.first(), heard.last()) {
            if heard.len() >= 4 && b.at - a.at > 1.0 {
                let pace = ((heard.len() - 1) as f64 / (b.at - a.at)).clamp(0.6, 5.0);
                self.pace = self.pace * 0.7 + pace * 0.3;
            }
        }
    }
}

/// How often to listen again.
pub const EVERY: Duration = Duration::from_millis(700);

#[cfg(test)]
mod tests {
    use super::*;

    // "Amazing Grace" (John Newton, 1779) and "Praise God, from whom all
    // blessings flow" (Thomas Ken, 1709): both long out of copyright.
    const V1: &str = "Amazing grace how sweet the sound\nThat saved a wretch like me";
    const V1B: &str = "I once was lost but now am found\nWas blind but now I see";
    const C: &str = "Praise God from whom all blessings flow\nPraise Him all creatures here below";
    const V2: &str = "'Twas grace that taught my heart to fear\nAnd grace my fears relieved";
    const V2B: &str = "How precious did that grace appear\nThe hour I first believed";

    struct Sing {
        f: Follower,
        up: usize,
        /// (when, to)
        moves: Vec<(f64, usize)>,
        /// When each sung slide's last word ended.
        ends: Vec<f64>,
        /// When each sung slide's first word began.
        starts: Vec<f64>,
    }

    /// Sings the slides in `order` at `pace`, heard `late` seconds after, with
    /// one word in `wrong` misheard.
    fn sing(slides: &[&str], order: &[usize], pace: f64, late: f64, wrong: usize) -> Sing {
        let texts: Vec<String> = slides.iter().map(|s| s.to_string()).collect();
        let mut all = vec![];
        let (mut t, mut starts, mut ends) = (2.0, vec![], vec![]);
        for s in order {
            starts.push(t);
            for w in words(slides[*s]) {
                let n = all.len();
                let word = if wrong > 0 && n % wrong == wrong - 1 { ["banana", "window", "yeah", "shadow"][n / wrong % 4].into() } else { w };
                all.push(Heard { word, at: t });
                // Real singing isn't a metronome.
                t += 1.0 / pace * if n % 3 == 0 { 1.3 } else { 0.85 };
            }
            ends.push(t);
            t += 0.6; // a breath
        }
        let mut f = Follower::new(&texts);
        let mut up = order[0];
        f.moved(up, 0.0);
        let mut moves = vec![];
        let mut now = 1.0;
        while now < t + 6.0 {
            let heard: Vec<Heard> = all.iter().filter(|h| h.at + late < now && now - h.at < 6.0).cloned().collect();
            if let Some(to) = f.hear(&heard, now) {
                moves.push((now, to));
                up = to;
                f.moved(to, now);
            }
            now += 0.7;
        }
        Sing { f, up, moves, ends, starts }
    }

    #[test]
    fn a_song_straight_through_at_any_pace() {
        let slides = [V1, V1B, C, V2, V2B];
        for pace in [1.0, 1.6, 2.2, 3.0] {
            for (late, wrong) in [(0.4, 0), (0.8, 4), (1.2, 4)] {
                let s = sing(&slides, &[0, 1, 2, 3, 4], pace, late, wrong);
                let to: Vec<usize> = s.moves.iter().map(|m| m.1).collect();
                assert_eq!(to, [1, 2, 3, 4], "pace {pace}, late {late}, one in {wrong} wrong: {:?}", s.moves);
                for (n, (when, _)) in s.moves.iter().enumerate() {
                    let off = when - s.ends[n];
                    assert!((-2.5..=late + 1.9).contains(&off), "slide {n} moved {off:.1} s from its end (pace {pace}, late {late})");
                }
            }
        }
    }

    #[test]
    fn a_chorus_again_and_a_verse_left_out() {
        // The order in ProPresenter is verse, chorus, verse. They sing the
        // chorus twice, then go back to the first verse.
        let slides = [V1, V1B, C, V2, V2B];
        let s = sing(&slides, &[0, 1, 2, 0, 1], 2.0, 0.6, 5);
        // After the chorus it goes on to verse 2, as the song says, then finds
        // they have gone back.
        // At the end it moves on to the next, like any song.
        assert_eq!(s.moves.iter().map(|m| m.1).collect::<Vec<_>>(), [1, 2, 3, 0, 1, 2], "{:?}", s.moves);
        let back = s.moves.iter().find(|m| m.1 == 0).expect("found verse 1 again");
        assert!(back.0 - s.starts[3] < 6.0, "took {:.1} s", back.0 - s.starts[3]);
        // Left out verse 1's second half and went to verse 2.
        let s = sing(&slides, &[0, 3, 4], 2.0, 0.6, 5);
        assert_eq!(s.up, 4, "{:?}", s.moves);
    }

    #[test]
    fn stays_put_when_nobody_is_singing_this_song() {
        let slides: Vec<String> = [V1, V1B, C].iter().map(|s| s.to_string()).collect();
        let mut f = Follower::new(&slides);
        f.moved(0, 0.0);
        assert_eq!(f.hear(&[], 5.0), None);
        // Someone praying over the music, with plenty of the same small words.
        let talk = words("Lord we thank you for all that you are and for this morning and that we can be here with you in your house and we ask that you would be with us all in this time and that your people would know you");
        for start in 0..30 {
            let heard: Vec<Heard> = talk.iter().cycle().skip(start).take(12).enumerate().map(|(i, w)| Heard { word: w.clone(), at: 20.0 + start as f64 + i as f64 * 0.4 }).collect();
            assert_eq!(f.hear(&heard, 25.0 + start as f64), None, "moved on {heard:?}");
        }
    }

    #[test]
    fn a_person_always_wins_and_the_last_slide_is_the_end() {
        let slides = [V1, V1B, C];
        let s = sing(&slides, &[0, 1, 2], 2.0, 0.6, 0);
        assert_eq!(s.up, 2);
        assert!(s.moves.iter().all(|m| m.1 < 3), "never runs off the end");
        let mut f = s.f;
        // Somebody puts the first slide back up. What was sung before doesn't drag it on.
        f.moved(0, 100.0);
        let old: Vec<Heard> = words(C).into_iter().enumerate().map(|(i, w)| Heard { word: w, at: 95.0 + i as f64 * 0.3 }).collect();
        assert_eq!(f.hear(&old, 102.0), None);
    }

    #[test]
    fn an_empty_slide_is_for_the_band() {
        let s = sing(&[V1, "", C], &[0, 2], 2.0, 0.6, 0);
        assert_eq!(s.moves.iter().map(|m| m.1).collect::<Vec<_>>(), [1, 2]);
    }
}
