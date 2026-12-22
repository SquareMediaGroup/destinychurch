// Does what a Siri shortcut asked for (app-intents/*.swift): a new sermon note,
// the serving checklist, the verse of the day, a chapter read aloud, or an event.
//
// The Swift side only leaves a request on the phone and opens the app. This is
// mounted once someone is signed in and past the launch screens
// (app/_layout.tsx), and picks up whatever is waiting, so it works from closed.
// Questions Siri answers by itself (next service, what's on) never come here.

import { useRef } from "react";
import { Alert } from "react-native";
import { router } from "expo-router";
import * as AppIntents from "expo-app-intents";
import { ukDate } from "@/components/VerseOfTheDay";
import { api } from "@/lib/api";
import { keys } from "@/lib/queries";
import { queryClient } from "@/lib/queryClient";
import { nextChecklist, readSiriRequest, type SiriRequest } from "@/lib/siriShortcuts";
import { bibleReading } from "@/state/bible";
import { bibleAudio } from "@/state/bibleAudio";
import { createNote } from "@/state/notes";
import { errorMessage } from "@/state/session";

async function run(request: SiriRequest): Promise<void> {
  switch (request.kind) {
    case "startNotes": {
      const note = await createNote(null, request.noteId);
      router.push(`/notes/${note.id}`);
      return;
    }
    case "openChecklist": {
      // Can't be loaded: the list screen says so, and offers to try again.
      const serving = await queryClient.fetchQuery({ queryKey: keys.serving, queryFn: () => api.serving(), staleTime: 5 * 60_000 }).catch(() => null);
      const next = nextChecklist(serving?.upcoming);
      if (next) router.push({ pathname: "/checklist/[slug]", params: next });
      else router.push("/checklists");
      return;
    }
    case "openVerse": {
      try {
        const verse = await queryClient.fetchQuery({ queryKey: ["votd", ukDate()], queryFn: () => api.verseOfTheDay(), staleTime: 3_600_000 });
        router.push({ pathname: "/passage", params: { id: verse.passageId, bible: String(verse.bibleId), votd: "1" } });
      } catch (err) {
        Alert.alert("Couldn't open today's verse", errorMessage(err));
      }
      return;
    }
    case "playChapter": {
      const version = await bibleReading.version();
      router.push({ pathname: "/passage", params: { id: request.chapterId, bible: String(version), whole: "1" } });
      await bibleAudio.play(request.chapterId, version);
      return;
    }
    case "openEvent":
      router.push({ pathname: "/event/[slug]", params: { slug: request.slug } });
      return;
  }
}

export function SiriShortcuts() {
  // The same request can be handed over again while it's being removed.
  const taken = useRef(new Set<string>());

  AppIntents.useAppIntents(async (pending) => {
    for (const invocation of pending) {
      if (taken.current.has(invocation.id)) continue;
      taken.current.add(invocation.id);
      const request = readSiriRequest(invocation, Date.now());
      // Off the queue first: opening a screen twice is worse than not at all.
      await AppIntents.removePendingInvocationAsync(invocation.id).catch(() => undefined);
      if (request) await run(request);
    }
  });

  return null;
}
