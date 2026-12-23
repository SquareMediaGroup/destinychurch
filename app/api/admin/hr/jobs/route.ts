import { NextResponse } from "next/server";
import { createServiceClient } from "@/utils/supabase/service";
import { slugify } from "@/lib/jobs";
import { recordAudit } from "@/lib/audit.server";
import { richHtmlForSave } from "@/lib/richHtml.server";

export async function GET() {
  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from("jobs")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

// Build a slug that doesn't collide with existing rows.
async function uniqueSlug(
  supabase: ReturnType<typeof createServiceClient>,
  base: string,
): Promise<string> {
  const root = slugify(base) || "role";
  let slug = root;
  let n = 2;
  // Cap attempts so a pathological case can't loop forever.
  for (let i = 0; i < 50; i++) {
    const { data } = await supabase.from("jobs").select("id").eq("slug", slug).maybeSingle();
    if (!data) return slug;
    slug = `${root}-${n++}`;
  }
  return `${root}-${Date.now()}`;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const title = body.title?.trim();

    if (!title) {
      return NextResponse.json({ error: "A job title is required" }, { status: 400 });
    }

    const supabase = createServiceClient();
    const slug = await uniqueSlug(supabase, body.slug?.trim() || title);

    const { data, error } = await supabase
      .from("jobs")
      .insert({
        title,
        slug,
        kind: body.kind || "job",
        department: body.department?.trim() || null,
        employment_type: body.employment_type || "full_time",
        location: body.location?.trim() || null,
        hours: body.hours?.trim() || null,
        salary: body.salary?.trim() || null,
        summary: body.summary?.trim() || null,
        description: await richHtmlForSave(body.description),
        closing_date: body.closing_date || null,
        is_published: body.is_published ?? false,
        sort_order: body.sort_order ?? 0,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await recordAudit({
      action: "create",
      section: "hr",
      entity: "job listing",
      entityId: data.id,
      entityLabel: data.title,
      summary: `Created the ${data.kind === "internship" ? "internship" : "job"} listing “${data.title}”${
        data.is_published ? " and published it to /jobs" : " (not published yet)"
      }`,
      after: data,
    });

    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected server error" },
      { status: 500 },
    );
  }
}
