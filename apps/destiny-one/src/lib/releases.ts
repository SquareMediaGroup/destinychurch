// What shipped in each release, latest first. Also decides whether the app
// shows the release splash (see releaseSplash.ts).
//
// Policy: every X.X release gets a splash. An X.X.X patch gets none, unless it
// is a really good bug fix: add an entry for it with `splash: true`. A patch
// with no entry never shows anything. Bump app.json's version and add the
// entry at the top when you ship.

import { Platform } from "react-native";
import type { IconName } from "@/components/Icon";

export interface Feature {
  icon: IconName;
  title: string;
  body: string;
}

export interface Release {
  /** "0.9" for a release, "0.9.1" for a patch worth announcing. */
  version: string;
  /** Required on a patch entry (X.X.X); a release (X.X) always shows. */
  splash?: boolean;
  /** Only for iPhones (Siri, say): Android never sees the entry or its splash. */
  iosOnly?: boolean;
  /** Only for Android: iPhones never see the entry or its splash. */
  androidOnly?: boolean;
  features: Feature[];
}

/** Releases with a name, by X.X: every patch of one shares it (0.22.1, 0.22.5 and so on are all Snow Leopard). */
const NAMES: Record<string, string> = { "0.22": "Snow Leopard" };

/** A version with its release's name after it: "0.22.5 Snow Leopard", or just "0.19.1". */
export function namedVersion(version: string): string {
  const name = NAMES[version.split(".").slice(0, 2).join(".")];
  return name ? `${version} ${name}` : version;
}

const ALL: Release[] = [
  {
    version: "0.24.5",
    features: [{ icon: "check", title: "Fewer words, clearer screens", body: "Less small print across the app. Group info and Blocked people now say who can look at chats: the safeguarding team, not leaders." }],
  },
  {
    version: "0.24.4",
    features: [{ icon: "palette", title: "Icons that make sense", body: "Prayer, serving, courses, verses and more each have their own icon now, and Unpin, Unlock and Unarchive look different from Pin, Lock and Archive." }],
  },
  {
    version: "0.24.3",
    features: [{ icon: "sparkle", title: "White on orange", body: "Icons and words on orange buttons are now white." }],
  },
  {
    version: "0.24.2",
    iosOnly: true,
    features: [{ icon: "sparkle", title: "Cards that open up", body: "Tap a sermon, an event or a note and it grows into its page. Drag the page down, or to the side, to put it back." }],
  },
  {
    version: "0.24.1",
    iosOnly: true,
    features: [{ icon: "sparkle", title: "Buttons that flow", body: "The glass buttons at the top now stay with you, changing shape as you move from page to page." }],
  },
  {
    version: "0.24",
    features: [
      { icon: "pencil", title: "Notes, made new", body: "Sermon notes are now a clean page you write straight on to, with headings, checklists, highlights, links and photos in a bar over the keyboard." },
      { icon: "book", title: "Verses appear as you type", body: "Type a reference like John 3:16 and its words go in, right under the line you wrote it on." },
      { icon: "clock", title: "Mark the moment", body: "Listening to a sermon? Tap the clock while you write to mark that moment. Tap the time later to hear it again." },
      { icon: "folder", title: "Pins and folders", body: "Keep the notes you go back to at the top, and sort the rest into folders." },
      { icon: "trash", title: "Recently deleted", body: "Deleted a note by mistake? It waits 30 days before it's gone for good." },
    ],
  },
  {
    version: "0.23.16",
    iosOnly: true,
    features: [{ icon: "chats", title: "Clearer chat previews", body: "Press and hold a chat and you always see its newest messages, with nothing covering the chat's name." }],
  },
  {
    version: "0.23.15",
    splash: true,
    iosOnly: true,
    features: [{ icon: "docLines", title: "Your notes, on your next iPhone", body: "Sermon notes, pinned chats, saved sermons and your chosen look are now part of your iPhone's iCloud backup. Set up a new iPhone from that backup, sign in, and they're back. Your chats are never in it." }],
  },
  {
    version: "0.23.14",
    iosOnly: true,
    features: [{ icon: "chats", title: "Steadier chat previews", body: "Pressing and holding the same chat twice in a row no longer closes the app." }],
  },
  {
    version: "0.23.13",
    androidOnly: true,
    features: [
      { icon: "headphones", title: "Sermons play again", body: "Listening to a sermon, and downloading one for later, now work on Android." },
      { icon: "sparkle", title: "DestinyAI is back in reach", body: "Its round button on Chats was hidden behind the tabs. It now sits above them." },
      { icon: "check", title: "Clearer menus", body: "The + menu in a chat is easier to read, menus show every choice, and Back closes them." },
    ],
  },
  {
    version: "0.23.11",
    iosOnly: true,
    features: [{ icon: "headphones", title: "More room while you listen", body: "With a sermon playing, the bar at the bottom shrinks as you scroll and the player sits beside it. With nothing playing, it stays full size." }],
  },
  {
    version: "0.23.9",
    features: [
      { icon: "chats", title: "Newest chats first", body: "The community with the latest message is now at the top of Chats. Archived chats are at the bottom." },
      { icon: "pencil", title: "Sermon notes have moved", body: "They're on the Church tab now, under Watch and listen." },
      { icon: "person", title: "A shorter Profile", body: "The privacy notice, terms and Bible copyright are together under About. Report a problem is now in Send feedback." },
      { icon: "apps", title: "Tabs that stay put", body: "The bar at the bottom no longer shrinks as you scroll, so every tab is one tap away." },
    ],
  },
  {
    version: "0.23.8",
    iosOnly: true,
    features: [{ icon: "chats", title: "Chats on iPhone Duo", body: "Open your phone while reading a chat and it stays in front of you, beside your list. The message box no longer gets stuck halfway up." }],
  },
  {
    version: "0.23.7",
    features: [{ icon: "sparkle", title: "What to ask next", body: "DestinyAI's suggestions now show as soon as it answers, even with the keyboard open." }],
  },
  {
    version: "0.23.6",
    splash: true,
    features: [
      { icon: "sparkle", title: "DestinyAI, one tap away", body: "It's now a round button at the bottom right. To mute or lock the chat, open it and tap the dots at the top." },
      { icon: "search", title: "Ask from Search", body: "Type a question in Search and tap Ask. DestinyAI opens and starts answering." },
      { icon: "chats", title: "Easier answers", body: "DestinyAI's replies fill the screen, and it suggests what to ask next. Ask how to get to church and you'll see a map." },
      { icon: "compass", title: "Discover groups", body: "Now shows every Connect Group, just like the Church tab." },
    ],
  },
  {
    version: "0.23.5",
    features: [{ icon: "headphones", title: "Remove podcast downloads", body: "See every episode on your phone and how much space it takes, and remove one or all of them. It's in your profile, under Storage and data, Free up storage." }],
  },
  {
    version: "0.23.4",
    splash: true,
    features: [{ icon: "apps", title: "Choose your app icon", body: "Fluffy, knitted, covered in sprinkles, or built from bricks. Pick from twelve new icons for your Home Screen in Profile, then App icon." }],
  },
  {
    version: "0.23.2",
    features: [{ icon: "check", title: "Fixes", body: "If you've been signed out, you can sign in again or remove the account from the list of accounts on your phone." }],
  },
  {
    version: "0.23.1",
    splash: true,
    features: [
      { icon: "people", title: "Your Connect Group's chat", body: "In a Connect Group that has a chat? Open the group from the Church tab and join its chat with one tap." },
      { icon: "chats", title: "See what a chat is for", body: "Leaders can link a chat to a Connect Group, or to a ministry like Production or Worship." },
    ],
  },
  {
    version: "0.23",
    features: [
      { icon: "calendar", title: "A new Church tab", body: "This Sunday's times and directions, what's coming up, and what's yours, all in one place. During the service, your notes are one tap away." },
      { icon: "headphones", title: "Listen to the podcast", body: "Play sermons with your phone locked, pick up where you left off, change the speed, set a sleep timer, or download them for later." },
      { icon: "search", title: "Find any sermon", body: "Search by title, speaker or series, and save the ones you want to come back to." },
      { icon: "calendar", title: "My serving", body: "See every date you're on the rota, and tell your team leader when you're away." },
      { icon: "people", title: "Connect Groups", body: "Find a small group that meets when you're free, and ask to join." },
      { icon: "bell", title: "Event reminders and tickets", body: "Get a reminder the day before and an hour before, and see ticket prices before you book." },
      { icon: "heart", title: "Take a next step", body: "Ask for prayer, get baptised, join a team or a course, or say you're new." },
    ],
  },
  {
    version: "0.22.5",
    features: [{ icon: "check", title: "Fixes", body: "The buttons behind a swiped chat (Read, Pin, More and Archive) work again. On iPhone, the ... on Chats opens Apple's own menu, and the menu when you hold a message is glass to match." }],
  },
  {
    version: "0.22.3",
    features: [
      { icon: "book", title: "The Bible tab has gone", body: "Verse of the day, verses in chats and sermon notes are all still here. Highlights and notes you made with YouVersion are safe in your YouVersion account." },
    ],
  },
  // 0.19 (DestinyAI composed layouts) has no entry on purpose: the feature ships switched off, so there is nothing
  // for members to see and no splash should show. Add the "0.19" entry when DestinyAI layouts are switched on.
  {
    version: "0.22.4",
    features: [{ icon: "check", title: "Fixes", body: "A failed edit keeps what you typed, read receipts catch up when you come back to a chat, and a double tap no longer saves a note twice." }],
  },
  {
    version: "0.22.2",
    features: [{ icon: "check", title: "Neater pop-ups", body: "Cards and buttons in sheets now sit evenly inside the corners of your phone's screen. The keyboard no longer hides the button on a prayer request. On iPhone Duo they're centred, and the buttons at the top have more room." }],
  },
  {
    version: "0.22.1",
    // 0.20 (the service plan and songs) and 0.21 (Snow Leopard) never went out on their own: they ship together here.
    splash: true,
    features: [
      { icon: "docLines", title: "The service plan", body: "Serving this week? See the running order, your team's notes, and each song's key and tempo." },
      { icon: "music", title: "Songs from Sunday", body: "Find the songs we sang at the last service, and open them in Spotify." },
      { icon: "check", title: "All about refinement", body: "The whole app has been gone over to look, sound and feel right." },
      { icon: "lock", title: "Locked chats stay locked", body: "Destiny One asks again whenever you come back, and hides what's on screen when you switch apps." },
      { icon: "people", title: "Easier for everyone", body: "Better with VoiceOver, larger text, Increase Contrast and Reduce Motion, with clearer orange text." },
      { icon: "play", title: "Sound that behaves", body: "A voice message stops when you play another or start a video, and recording carries on if your phone locks." },
      { icon: "bell", title: "Tidier notifications", body: "Grouped by chat, and cleared once you've read them." },
      { icon: "photo", title: "Lots of small things", body: "Send up to five photos at once, tap phone numbers and emails, select part of a message, and forms ask before throwing away what you've written." },
    ],
  },
  {
    version: "0.19.4",
    splash: true,
    iosOnly: true,
    features: [
      { icon: "clock", title: "Ask Siri about church", body: "Say \"When's the next service in Destiny One\" or \"What's on in Destiny One\"." },
      { icon: "docLines", title: "Straight to where you need", body: "\"Start sermon notes\", \"Open my serving checklist\" or \"Read today's verse\", then \"in Destiny One\"." },
    ],
  },
  {
    version: "0.19.3",
    features: [
      { icon: "photo", title: "Attaching works on older iPhones", body: "Photos, videos and documents open from the + menu again, and the menu is now Apple's own." },
      { icon: "check", title: "Tidier on iOS 17", body: "The tab bar has its background back, and pop-up pages no longer start with a gap." },
    ],
  },
  {
    version: "0.19.2",
    features: [{ icon: "check", title: "Fixes", body: "Locked chats lock again when you leave the app, and scheduling a poll keeps the message you were typing." }],
  },
  {
    version: "0.19.1",
    features: [{ icon: "check", title: "Tabs on iPhone Duo", body: "The tabs now show when you open the app with your phone already unfolded." }],
  },
  {
    version: "0.18.2",
    features: [{ icon: "book", title: "Easier to find your place", body: "A clearer list of books with your recent chapters, and a new version picker." }, { icon: "check", title: "Better on iPhone Duo", body: "Unfolded, chats, Bible chapters and settings open beside the list." }, { icon: "search", title: "Search everything", body: "Chats, messages, groups, events and Bible verses in one place." }],
  },
  {
    version: "0.18.1",
    splash: true,
    features: [
      { icon: "book", title: "A Bible tab", body: "Every book and chapter, in the version you choose." },
      { icon: "play", title: "Audio Bible", body: "Listen with the screen off, at your speed, following along verse by verse." },
      { icon: "search", title: "Search, videos and notes", body: "Find verses by theme, watch Bible videos, and keep your YouVersion notes." },
    ],
  },
  {
    version: "0.18",
    // The start of the YouVersion update, so an X.X release (always shows the splash).
    features: [
      { icon: "book", title: "Connect YouVersion", body: "Connect your Bible App account to highlight verses and keep private notes." },
      { icon: "play", title: "Listen and search", body: "Play a chapter aloud, and find verses by what they're about in Search." },
    ],
  },
  {
    version: "0.17.3",
    // A small change, so a patch with no splash.
    features: [{ icon: "book", title: "A slimmer verse of the day", body: "The verse of the day now takes less room. Tap it to open the full card." }],
  },
  {
    version: "0.17.1",
    // A redesign of one card and a small fix, so a patch with no splash.
    features: [
      { icon: "book", title: "A new verse of the day", body: "The verse now sits on a new photo each day, and tapping it opens the whole chapter, with headings and verse numbers." },
      { icon: "check", title: "Close Getting started", body: "Tap the cross on the Getting started card to put it away." },
    ],
  },
  {
    version: "0.17",
    // A new look, so an X.X release (always shows the splash).
    features: [
      { icon: "sparkle", title: "Apple's own blur", body: "On iOS 26, Chats, Church, Search and Profile blur under their titles as you scroll." },
      { icon: "search", title: "Buttons that flow", body: "On iOS 26, the orange + now morphs into Search as you open a chat, and back again." },
      { icon: "info", title: "Names on the tabs", body: "Chats, Church, Search and Profile are named under their icons." },
    ],
  },
  {
    version: "0.16.6",
    // A visual polish, so a patch with no splash.
    features: [{ icon: "sparkle", title: "Smoother Chats", body: "On iOS 26, Chats now blurs under its title the way Apple's own apps do." }],
  },
  {
    version: "0.16.5",
    // A small change, so a patch with no splash.
    features: [{ icon: "info", title: "Names on the tabs", body: "Chats, Church, Search and Profile are now named under their icons." }],
  },
  {
    version: "0.16.4",
    // A visual polish, so a patch with no splash.
    features: [{ icon: "sparkle", title: "Smoother buttons", body: "On iOS 26, the buttons at the top of Chats now morph the way Apple's own do." }],
  },
  {
    version: "0.16.3",
    // A visual polish, so a patch with no splash.
    features: [{ icon: "sparkle", title: "Smoother tabs", body: "On iOS 26, Church, Search and Profile now blur under their titles the way Apple's own apps do." }],
  },
  {
    version: "0.16.2",
    // Small fixes, so a patch with no splash.
    features: [
      { icon: "check", title: "Tidier on Android", body: "Tab icons show and sit level, and the status bar and titles stay readable as you scroll." },
      { icon: "clock", title: "Loading and sermons", body: "Chats show message placeholders while they load, and older sermons show their full date and length." },
    ],
  },
  {
    version: "0.16.1",
    // A small polish, so a patch with no splash.
    features: [
      { icon: "search", title: "Buttons that morph", body: "The buttons at the top now flow between Chats and a chat: ... becomes Back, and the orange + becomes Search." },
    ],
  },
  {
    version: "0.16",
    // New ways to tidy your chats, so an X.X release (always shows the splash).
    features: [
      { icon: "pin", title: "Pin and mark unread", body: "Swipe a chat right to pin it to the top of its community, or mark it read or unread." },
      { icon: "more", title: "More for each chat", body: "Swipe a chat left for More: mute, group info, pin, add to Favourites, leave or delete it." },
      { icon: "lock", title: "Lock a chat", body: "Lock a chat from More and it needs Face ID or your passcode to open. You still get notifications, without the message." },
      { icon: "checkCircle", title: "Select and read all", body: "Tap the ... button on Chats to select several chats at once, or read them all." },
    ],
  },
  {
    version: "0.15",
    // A big new feature, so an X.X release (always shows the splash).
    features: [
      { icon: "checklist", title: "Team checklists", body: "Serving on Sunday? The Church tab shows your rota slot and its checklist. Tick tasks as you go, then send it to your team leaders." },
      { icon: "people", title: "Who's on with you", body: "See who else is serving with you, filled in from the rota." },
    ],
  },
  {
    version: "0.14.11",
    // A simplification: no splash.
    features: [
      { icon: "check", title: "Simpler photo wallpapers", body: "Photo wallpapers now have one Blur switch instead of the dim and blur sliders." },
    ],
  },
  {
    version: "0.14.10",
    // A hidden extra: no splash.
    features: [
      { icon: "check", title: "A secret black", body: "Tap True dark ten times in a row for a pure black page that switches off OLED pixels. Do it again to go back." },
    ],
  },
  {
    version: "0.14.9",
    // Small fixes: no splash.
    features: [
      { icon: "person", title: "Your picture stays put", body: "Your profile picture no longer disappears from the tab bar when you leave the app and come back." },
      { icon: "heart", title: "A church for Church", body: "The Church tab has its own church icon." },
    ],
  },
  {
    version: "0.14.8",
    // A new way to do something, so it gets the splash.
    splash: true,
    features: [
      { icon: "book", title: "Pick a verse", body: "Tap + and choose Verse, then tap the book, chapter and verse. Tap a second verse for a range, or just type it." },
      { icon: "book", title: "Tidier verses", body: "The copyright under a verse is now one line. Tap it, or go to Bible copyright in Profile, to read it all." },
    ],
  },
  {
    version: "0.14.7",
    // Small fixes: no splash.
    features: [
      { icon: "book", title: "Better verses", body: "Long verses always have Read more, a verse that doesn't exist says so, and sharing one asks you first." },
      { icon: "person", title: "Your picture stays put", body: "Your profile picture no longer goes missing from the tab bar on a slow connection." },
    ],
  },
  {
    version: "0.14.6",
    // A new thing to see on every message, so it gets the splash.
    splash: true,
    features: [
      { icon: "check", title: "Sent and read ticks", body: "A clock means your message is still sending. Two grey ticks mean it's sent, and two orange ticks mean everyone has read it." },
    ],
  },
  {
    version: "0.14.4",
    // Only changes the sign-in screen, which people see before any splash: no splash.
    features: [
      { icon: "person", title: "Sign in with ChurchSuite", body: "Sign in with your My ChurchSuite login. New to Destiny Church? Tap New to Destiny Church to get started." },
    ],
  },
  {
    version: "0.14.3",
    // A new tab and RSVPs, so it gets the splash.
    splash: true,
    features: [
      { icon: "calendar", title: "Church tab", body: "Live services, what's coming up, the latest sermons and Give, all in one new tab." },
      { icon: "check", title: "Say you're going", body: "Tap an event to say Going or Maybe. You can see how many others are going too." },
    ],
  },
  {
    version: "0.14.1",
    // New features, not a small fix, so it gets the splash.
    splash: true,
    features: [
      { icon: "book", title: "Verses in chat", body: "Type a reference like John 3:16 and the verse shows under your message, with Read in Bible App. Or tap + and choose Verse." },
      { icon: "book", title: "Verse of the day", body: "A new verse at the top of Chats every day. Tap it to read more or share it. You can hide it in Appearance." },
      { icon: "pencil", title: "Sermon notes", body: "Take notes during a sermon from Profile, or tap Take notes on a sermon. Verses you type show under your note. Notes stay on your phone." },
    ],
  },
  {
    version: "0.14",
    features: [
      { icon: "check", title: "Getting started", body: "New to Destiny One? A short checklist at the top of Chats helps you set up: a profile picture, notifications, your first group. It ticks itself as you go." },
      { icon: "clock", title: "Schedule messages", body: "Leaders: hold Send and choose Schedule to send a message, photo, event or poll later. Change or cancel it any time before it goes." },
      { icon: "poll", title: "Polls that close", body: "Give a poll a closing time. When it closes, DestinyAI posts the result in the chat." },
      { icon: "heart", title: "Prayer requests", body: "Tap + and choose Prayer request to ask your group to pray. Others can tap I prayed, and you can mark it answered." },
      { icon: "compass", title: "Discover groups", body: "Find groups open to new people on the Search tab and ask to join. A leader will answer." },
    ],
  },
  {
    version: "0.13",
    features: [
      { icon: "video", title: "Send videos", body: "Tap the + button, then Video. Videos are shrunk on your phone before they send, so they upload quickly and use less data. Up to 3 minutes." },
      { icon: "clock", title: "Videos last 28 days", body: "To keep storage down, a video is deleted 28 days after it is sent. The message stays, and each video shows how long it has left." },
      { icon: "download", title: "Keep what matters", body: "Open a video and tap Keep to save a copy to your phone before it expires." },
    ],
  },
  {
    version: "0.12",
    features: [
      { icon: "archive", title: "Archive chats", body: "Swipe a chat or press and hold it, then Archive. It moves to Archived at the top of Chats and goes quiet, though @mentions still reach you. Only you see the change." },
      { icon: "sparkle", title: "DestinyAI, smarter and faster", body: "Answers appear as they're written, and you can see what it's doing while you wait. It can now play a sermon right in the chat." },
      { icon: "sliders", title: "Simpler Appearance controls", body: "Fade and Blur are now five easy steps from Low to High, so adjusting them no longer fights the swipe back." },
      { icon: "search", title: "Search, ready to type", body: "Tap the Search tab and the keyboard opens straight away." },
      { icon: "chats", title: "Smoother chat previews", body: "Pressing and holding a chat shows a cleaner preview, and peeking again and again no longer crashes the app." },
      { icon: "check", title: "Sharper reactions, and lots of fixes", body: "Emoji reactions stay crisp while they animate, sermon cards no longer leave the chat blank, and plenty of smaller fixes besides." },
    ],
  },
  {
    version: "0.10",
    features: [
      { icon: "sparkle", title: "Meet DestinyAI", body: "Smart Search, now in Destiny One. Find it at the top of Chats and ask about events, services, groups, sermons or giving." },
      { icon: "chats", title: "Ask it in any group", body: "Type @DestinyAI and your question. It answers in the chat, as a reply to you." },
      { icon: "reply", title: "Give it context", body: "Reply to a message, then tag @DestinyAI, and it reads that message too. It can't see anything else in your chats." },
      { icon: "calendar", title: "Knows what's on", body: "It reads the church calendar live, so it can tell you when things are and how to sign up." },
    ],
  },
  {
    version: "0.9",
    features: [
      { icon: "camera", title: "A camera built into Destiny One", body: "Take a photo without leaving the chat. Tap the + button, then Camera." },
      { icon: "mic", title: "Voice messages, WhatsApp style", body: "Hold the microphone to record and let go to send. Slide left to cancel, or up to lock it and keep your hands free." },
      { icon: "photo", title: "Photos, files and voice notes that just work", body: "Fixes for the photo and file pickers not opening from the + sheet, and for voice messages that wouldn't send." },
      { icon: "person", title: "Profile photo in light and dark", body: "Your picture no longer disappears from the tab bar when you switch between light and dark." },
    ],
  },
  {
    version: "0.8",
    features: [
      { icon: "pencil", title: "Edit messages", body: "Fix a typo for 15 minutes after sending. Press and hold your message, then Edit." },
      { icon: "people", title: "@mentions", body: "Type @ to mention someone. They'll hear about it even if they've muted the group." },
      { icon: "pin", title: "Pinned messages", body: "Group admins can pin up to 3 messages to the top of a chat." },
      { icon: "check", title: "Seen by", body: "See who has read your messages. You can turn read receipts off in Profile." },
      { icon: "photo", title: "Photos, full screen", body: "Pinch to zoom, swipe between photos, and save them to your library." },
      { icon: "doc", title: "Photos and files", body: "Everything shared in a chat, in Group info." },
      { icon: "mic", title: "Voice messages", body: "Tap the microphone to record up to 5 minutes." },
      { icon: "forward", title: "Forward", body: "Send a message on to another chat you're in." },
      { icon: "share", title: "Share into Destiny One", body: "Share photos, PDFs and links from other apps straight into a chat." },
      { icon: "bell", title: "Reply from notifications", body: "Reply or mark as read without opening the app." },
      { icon: "calendar", title: "Upcoming events", body: "See what's on in Search, and share an event to a chat." },
      { icon: "chats", title: "Typing and link previews", body: "See when someone's typing, and a preview of links people share." },
      { icon: "help", title: "Help, and a tidier Profile", body: "Answers to common questions, and Profile grouped into sections." },
    ],
  },
];

export const RELEASES = ALL.filter((r) => (Platform.OS === "ios" ? !r.androidOnly : !r.iosOnly));
