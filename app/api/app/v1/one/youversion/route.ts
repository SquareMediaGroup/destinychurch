import type { D1YouVersionRequest } from "@destiny/shared";
import { requireMember } from "@/lib/destinyOne/auth.server";
import { OneError, limit, oneJson, oneRoute } from "@/lib/destinyOne/http";
import * as yv from "@/lib/destinyOne/youversion.server";

// POST /api/app/v1/one/youversion  { action, ... }
//
// Everything a member does with their own YouVersion account. Always a POST, so
// their token travels in the body and never in an address that gets logged.

export const dynamic = "force-dynamic";

export const POST = oneRoute(async (request) => {
  const caller = await requireMember(request);
  await limit("bible", caller.member.id, 120);
  const body = (await request.json().catch(() => null)) as D1YouVersionRequest | null;
  const str = (v: unknown) => {
    if (typeof v !== "string" || !v || v.length > 8000) throw new OneError("invalid", "That request isn't valid.");
    return v;
  };
  const bible = (v: unknown) => {
    if (!Number.isInteger(v) || (v as number) <= 0) throw new OneError("invalid", "That Bible version isn't valid.");
    return v as number;
  };

  switch (body?.action) {
    case "start":
      return oneJson({ url: yv.authorizeUrl({ challenge: str(body.challenge), state: str(body.state), nonce: str(body.nonce) }) });
    case "exchange":
      return oneJson(await yv.exchangeCode(str(body.code), str(body.verifier)));
    case "refresh":
      return oneJson(await yv.refreshTokens(str(body.refreshToken)));
    case "highlights":
      return oneJson(await yv.listHighlights(str(body.accessToken), bible(body.bibleId), str(body.chapterId)));
    case "highlight":
      await yv.setHighlight(str(body.accessToken), bible(body.bibleId), str(body.passageId), body.color === null ? null : str(body.color));
      return oneJson({ ok: true });
    case "notes":
      return oneJson(await yv.listNotes(str(body.accessToken), bible(body.bibleId), str(body.chapterId)));
    case "allNotes":
      return oneJson(await yv.allNotes(str(body.accessToken), body.page ? str(body.page) : undefined));
    case "editNote":
      await yv.editNote(str(body.accessToken), str(body.noteId), str(body.content));
      return oneJson({ ok: true });
    case "addNote":
      await yv.addNote(str(body.accessToken), bible(body.bibleId), str(body.passageId), str(body.content));
      return oneJson({ ok: true });
    case "deleteNote":
      await yv.deleteNote(str(body.accessToken), str(body.noteId));
      return oneJson({ ok: true });
    default:
      throw new OneError("invalid", "That request isn't valid.");
  }
});
