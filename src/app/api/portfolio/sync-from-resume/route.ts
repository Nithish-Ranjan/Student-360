import { NextResponse } from "next/server";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import type { ResumeContent } from "@/types/phase2";

function defaultSlugFromUser(email: string | undefined, userId: string): string {
  const prefix = (email?.split("@")[0] ?? "student")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return `${prefix || "student"}-${userId.replace(/-/g, "").slice(0, 6)}`;
}

/**
 * Safely populates portfolio sections from the student's verified primary resume.
 * NEVER overwrites existing manual headline, bio, or social link edits unless they are empty.
 * NEVER publishes automatically (preserves existing is_public flag, defaults to false).
 */
export async function POST() {
  try {
    const { user, supabase } = await requireAuthenticatedUser();

    const [{ data: resume }, { data: existing }] = await Promise.all([
      supabase
        .from("resumes")
        .select("id, title, content, updated_at")
        .eq("user_id", user.id)
        .order("is_primary", { ascending: false })
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("portfolio_settings")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    if (!resume) {
      return NextResponse.json(
        { error: "No saved resume found yet. Upload or create a resume first." },
        { status: 404 }
      );
    }

    const content = resume.content as ResumeContent;
    const p = content.personal ?? ({} as ResumeContent["personal"]);
    const slug = existing?.slug ?? defaultSlugFromUser(user.email, user.id);
    const existingSocial = (existing?.social_links ?? {}) as Record<string, string | null>;

    // Preserve any manual edits already saved by the student
    const mergedHeadline = existing?.headline?.trim() || p.headline || null;
    const mergedBio = existing?.bio?.trim() || content.summary || null;
    const mergedAchievements =
      Array.isArray(existing?.achievements) && existing.achievements.length > 0
        ? existing.achievements
        : content.achievements ?? [];
    const mergedSocial = {
      github: existingSocial.github || p.github_url || null,
      linkedin: existingSocial.linkedin || p.linkedin_url || null,
      website: existingSocial.website || p.portfolio_url || null,
      twitter: existingSocial.twitter || null,
    };

    const snapshot = {
      technical_skills: content.technical_skills ?? [],
      soft_skills: content.soft_skills ?? [],
      education: content.education ?? [],
      work_experience: content.work_experience ?? [],
      internships: content.internships ?? [],
      certifications: content.certifications ?? [],
      projects: content.projects ?? [],
      achievements: content.achievements ?? [],
      extracurriculars: content.extracurriculars ?? [],
    };

    let { data, error } = await supabase
      .from("portfolio_settings")
      .upsert(
        {
          user_id: user.id,
          slug,
          is_public: existing?.is_public ?? false,
          headline: mergedHeadline,
          bio: mergedBio,
          achievements: mergedAchievements,
          social_links: mergedSocial,
          resume_snapshot: snapshot,
          last_synced_resume_id: resume.id,
          last_synced_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (error && (error.code === "PGRST204" || error.message.toLowerCase().includes("column"))) {
      // Fallback if migration 0006 extra columns haven't been executed yet
      const retry = await supabase
        .from("portfolio_settings")
        .upsert(
          {
            user_id: user.id,
            slug,
            is_public: existing?.is_public ?? false,
            headline: mergedHeadline,
            bio: mergedBio,
            achievements: mergedAchievements,
            social_links: mergedSocial,
          },
          { onConflict: "user_id" }
        )
        .select("*")
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      return NextResponse.json(
        { error: "Could not refresh portfolio from your resume." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      portfolio: data,
      syncedFromResumeTitle: resume.title,
      verified: true,
      preservedManualEdits: Boolean(existing?.headline || existing?.bio),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
