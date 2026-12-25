import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  isMigrationMissingError,
  portfolioUpdateSchema,
} from "@/features/phase2/validation";

function defaultSlugFromUser(email: string | undefined, userId: string): string {
  const prefix = (email?.split("@")[0] ?? "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  const shortId = userId.replace(/-/g, "").slice(0, 6);
  const combined = `${prefix || "student"}-${shortId}`;
  return combined.length >= 3 ? combined : `student-${shortId}`;
}

export async function GET() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const { data, error } = await supabase
      .from("portfolio_settings")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      if (isMigrationMissingError(error)) {
        return NextResponse.json(
          { error: "Run 0003_phase2_growth_ecosystem.sql in Supabase Cloud.", migrationRequired: true },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Unable to load portfolio settings." }, { status: 500 });
    }

    return NextResponse.json({
      portfolio: data ?? null,
      suggestedSlug: defaultSlugFromUser(user.email, user.id),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const parsed = portfolioUpdateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid portfolio settings." },
        { status: 400 }
      );
    }

    const { data: existing } = await supabase
      .from("portfolio_settings")
      .select("user_id, slug")
      .eq("user_id", user.id)
      .maybeSingle();

    const slug = parsed.data.slug ?? existing?.slug ?? defaultSlugFromUser(user.email, user.id);

    const { data, error } = await supabase
      .from("portfolio_settings")
      .upsert(
        {
          user_id: user.id,
          ...parsed.data,
          slug,
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "That portfolio URL slug is already taken. Please choose another." },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: "Failed to save portfolio settings." }, { status: 500 });
    }

    return NextResponse.json({ portfolio: data, verified: true });
  } catch (error) {
    return handleApiError(error);
  }
}
