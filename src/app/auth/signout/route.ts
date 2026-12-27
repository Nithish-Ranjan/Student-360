import { NextResponse } from "next/server";
import { getRequestOrigin } from "@/lib/config/app-url";
import { createClient, isServerSupabaseConfigured } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const origin = getRequestOrigin(request);
  if (isServerSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(`${origin}/login`, { status: 303 });
}
