import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import { JARVIS_ACTION_REGISTRY } from "@/lib/jarvis/action-registry";

const executeBodySchema = z.object({
  action: z.enum([
    "navigate_dashboard",
    "navigate_profile",
    "navigate_settings",
    "get_profile",
    "update_profile",
    "create_task",
  ]),
  parameters: z.record(z.unknown()).default({}),
  confirmed: z.boolean().default(false),
  clientRequestId: z.string().trim().max(100).optional(),
});

export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = executeBodySchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid JARVIS action request." },
        { status: 400 }
      );
    }

    const definition = JARVIS_ACTION_REGISTRY[parsed.data.action];
    if (!definition) {
      return NextResponse.json(
        { error: "Requested action is not registered." },
        { status: 400 }
      );
    }

    if (definition.requiresConfirmation && !parsed.data.confirmed) {
      return NextResponse.json(
        {
          error: "Confirmation is required before executing this action.",
          requiresConfirmation: true,
        },
        { status: 409 }
      );
    }

    const validatedParams = definition.inputSchema.safeParse(parsed.data.parameters);
    if (!validatedParams.success) {
      return NextResponse.json(
        {
          error:
            validatedParams.error.issues[0]?.message ??
            "Action parameters failed validation.",
        },
        { status: 400 }
      );
    }

    const result = await definition.execute(validatedParams.data, {
      userId: user.id,
      userEmail: user.email,
      userMetadata: (user.user_metadata ?? {}) as Record<string, unknown>,
      supabase,
      clientRequestId: parsed.data.clientRequestId,
    });

    return NextResponse.json({ result }, { status: result.success ? 200 : 422 });
  } catch (error) {
    return handleApiError(error);
  }
}
