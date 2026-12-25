import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { handleApiError, requireAuthenticatedUser } from "@/lib/security/auth";
import {
  GeminiStructuredError,
  generateStructuredJson,
} from "@/lib/gemini/structured";

export const runtime = "nodejs";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

function sanitizeName(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 80);
}

// Null-safe helpers so Gemini returning null for optional resume fields never crashes parsing
const safeStr = (max = 2000) =>
  z.preprocess(
    (v) => (v === null || v === undefined ? "" : String(v).trim()),
    z.string().max(max)
  );

const safeStrArr = (maxItems = 40, maxLen = 300) =>
  z.preprocess(
    (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.trim().length > 0).map((x) => x.trim().slice(0, maxLen)).slice(0, maxItems) : []),
    z.array(z.string())
  );

const safeResumeContentSchema = z.object({
  personal: z
    .object({
      full_name: safeStr(120),
      email: safeStr(180),
      phone: safeStr(40),
      location: safeStr(120),
      linkedin_url: safeStr(300),
      github_url: safeStr(300),
      portfolio_url: safeStr(300),
      headline: safeStr(180),
    })
    .default({
      full_name: "",
      email: "",
      phone: "",
      location: "",
      linkedin_url: "",
      github_url: "",
      portfolio_url: "",
      headline: "",
    }),
  summary: safeStr(2000),
  education: z
    .array(
      z.object({
        id: safeStr(80).transform((v) => v || `edu-${Math.random().toString(36).slice(2, 8)}`),
        institution: safeStr(160),
        degree: safeStr(140),
        field: safeStr(140),
        start_date: safeStr(40),
        end_date: safeStr(40),
        gpa: safeStr(40),
        highlights: safeStr(1000),
      })
    )
    .max(15)
    .default([]),
  technical_skills: safeStrArr(60, 60),
  soft_skills: safeStrArr(40, 60),
  projects: z
    .array(
      z.object({
        id: safeStr(80).transform((v) => v || `proj-${Math.random().toString(36).slice(2, 8)}`),
        name: safeStr(160),
        role: safeStr(120),
        tech_stack: safeStr(300),
        url: safeStr(400),
        start_date: safeStr(40),
        end_date: safeStr(40),
        description: safeStr(2000),
      })
    )
    .max(20)
    .default([]),
  internships: z
    .array(
      z.object({
        id: safeStr(80).transform((v) => v || `int-${Math.random().toString(36).slice(2, 8)}`),
        organization: safeStr(160),
        role: safeStr(140),
        location: safeStr(120),
        start_date: safeStr(40),
        end_date: safeStr(40),
        current: z.preprocess((v) => Boolean(v), z.boolean()),
        description: safeStr(2000),
      })
    )
    .max(15)
    .default([]),
  work_experience: z
    .array(
      z.object({
        id: safeStr(80).transform((v) => v || `exp-${Math.random().toString(36).slice(2, 8)}`),
        organization: safeStr(160),
        role: safeStr(140),
        location: safeStr(120),
        start_date: safeStr(40),
        end_date: safeStr(40),
        current: z.preprocess((v) => Boolean(v), z.boolean()),
        description: safeStr(2000),
      })
    )
    .max(15)
    .default([]),
  certifications: z
    .array(
      z.object({
        id: safeStr(80).transform((v) => v || `cert-${Math.random().toString(36).slice(2, 8)}`),
        name: safeStr(160),
        issuer: safeStr(140),
        date: safeStr(40),
        url: safeStr(400),
      })
    )
    .max(25)
    .default([]),
  achievements: safeStrArr(25, 300),
  extracurriculars: safeStrArr(25, 300),
});

const extractionResultSchema = z.object({
  content: safeResumeContentSchema,
  missing_fields: safeStrArr(20, 160),
  uncertain_fields: safeStrArr(20, 200),
  suggested_title: safeStr(140),
});

async function extractDocumentText(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): Promise<string> {
  const isPdf =
    mimeType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf");
  if (isPdf) {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const { text } = await extractText(pdf, { mergePages: true });
    return typeof text === "string" ? text.trim() : "";
  }
  const result = await mammoth.extractRawText({ buffer });
  return (result.value ?? "").trim();
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireAuthenticatedUser();
    const formData = await request.formData();

    const consent = formData.get("aiConsent");
    if (consent !== "true") {
      return NextResponse.json(
        {
          error:
            "Please confirm your consent before sending extracted document text to Gemini for structured extraction.",
        },
        { status: 400 }
      );
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Please attach a PDF or DOCX resume file." }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: "The selected file is empty." }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Resume file exceeds the 5 MB upload limit." },
        { status: 400 }
      );
    }

    const lowerName = (file.name || "").toLowerCase();
    const effectiveMime = ALLOWED_MIME.has(file.type)
      ? file.type
      : lowerName.endsWith(".pdf")
      ? "application/pdf"
      : lowerName.endsWith(".docx")
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : "";

    if (!effectiveMime) {
      return NextResponse.json(
        { error: "Only PDF (.pdf) and Word (.docx) resume files are supported." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const fileHash = crypto.createHash("sha256").update(buffer).digest("hex");

    // Duplicate prevention: detect if exact same document was already imported
    const { data: dupRow, error: dupErr } = await supabase
      .from("resumes")
      .select("id, title, created_at")
      .eq("user_id", user.id)
      .eq("source_file_hash", fileHash)
      .maybeSingle();

    if (!dupErr && dupRow) {
      return NextResponse.json(
        {
          error: `This exact file was already imported as "${dupRow.title}". Open that version to edit or analyze it, or upload an updated file.`,
          duplicateResumeId: dupRow.id,
        },
        { status: 409 }
      );
    }

    // 1. Extract real selectable text locally on the server
    let extractedText = "";
    try {
      extractedText = await extractDocumentText(buffer, effectiveMime, file.name);
    } catch (err) {
      console.error("[Resume Extract Error]", err instanceof Error ? err.message : "unknown");
      return NextResponse.json(
        {
          error:
            "We could not read text from this document. Export it as a standard text-based PDF or DOCX, or create your resume manually.",
        },
        { status: 422 }
      );
    }

    if (extractedText.length < 40) {
      return NextResponse.json(
        {
          error:
            "No selectable text could be extracted. This looks like a scanned or image-only PDF. Built-in OCR is not available—please upload a text-based PDF/DOCX or choose Create New Resume.",
          scannedPdfDetected: true,
        },
        { status: 422 }
      );
    }

    // 2. Preserve original document in private Supabase Storage bucket
    const cleanFileName = sanitizeName(file.name || "resume");
    const objectPath = `${user.id}/${Date.now()}-${cleanFileName}`;
    let storedPath: string | null = null;
    let storageWarning: string | null = null;

    const { error: uploadError } = await supabase.storage
      .from("resume-documents")
      .upload(objectPath, buffer, {
        contentType: effectiveMime,
        upsert: false,
      });

    if (uploadError) {
      storageWarning =
        "Original file archival is waiting on migration 0006_phase2_refinement_complete.sql (bucket 'resume-documents'). Extracted resume details are ready below for review.";
    } else {
      storedPath = objectPath;
    }

    // 3. Structured extraction via Gemini (compact prompt + strict token cap + anti-fabrication)
    const truncatedText = extractedText.slice(0, 11000);
    const { data: parsed, model } = await generateStructuredJson({
      scope: "general",
      maxOutputTokens: 2048,
      temperature: 0.05,
      systemInstruction: `Parse actual resume text into JSON strictly matching keys: suggested_title, content:{personal:{full_name,email,phone,location,linkedin_url,github_url,portfolio_url,headline},summary,education:[{id,institution,degree,field,start_date,end_date,gpa,highlights}],technical_skills:[],soft_skills:[],projects:[{id,name,role,tech_stack,url,start_date,end_date,description}],internships:[{id,organization,role,location,start_date,end_date,current,description}],work_experience:[{id,organization,role,location,start_date,end_date,current,description}],certifications:[{id,name,issuer,date,url}],achievements:[],extracurriculars:[]}, missing_fields:[], uncertain_fields:[].
Rules:
- Extract ONLY facts explicitly present. NEVER invent missing values.
- Use "" for missing strings and [] for missing arrays.
- List notable missing standard fields in missing_fields and ambiguous parses in uncertain_fields.
- Give each list entry a short unique id (e.g. "edu-1", "proj-1", "int-1", "exp-1", "cert-1").`,
      prompt: `File: ${file.name}\n\n${truncatedText}`,
      schema: extractionResultSchema,
    });

    // Return draft for explicit student review — DO NOT save to public.resumes yet!
    return NextResponse.json({
      draft: {
        title:
          parsed.suggested_title ||
          file.name.replace(/\.(pdf|docx)$/i, "").slice(0, 100) ||
          "Imported Resume",
        content: parsed.content,
        missing_fields: parsed.missing_fields,
        uncertain_fields: parsed.uncertain_fields,
        source_file_path: storedPath,
        source_file_name: file.name,
        source_file_mime: effectiveMime,
        source_file_hash: fileHash,
        extraction_status: "extracted",
        model_used: model,
        extracted_char_count: extractedText.length,
        storage_warning: storageWarning,
      },
    });
  } catch (error) {
    if (error instanceof GeminiStructuredError) {
      return NextResponse.json({ error: error.userMessage }, { status: error.status });
    }
    return handleApiError(error);
  }
}
