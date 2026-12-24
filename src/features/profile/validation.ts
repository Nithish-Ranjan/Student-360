import { z } from "zod";

const optionalTrimmed = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalInt = (min: number, max: number, label: string) =>
  z.preprocess(
    (v) => {
      if (v === undefined) return undefined;
      if (v === null || v === "") return null;
      return typeof v === "string" ? Number(v.trim()) : v;
    },
    z
      .number({ invalid_type_error: `${label} must be a number.` })
      .int(`${label} must be a whole number.`)
      .min(min, `${label} must be at least ${min}.`)
      .max(max, `${label} cannot exceed ${max}.`)
      .nullable()
      .optional()
  );

export const personalStepSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Please enter your full name (at least 2 characters).")
    .max(120, "Full name cannot exceed 120 characters."),
  phone: optionalTrimmed(30).refine(
    (v) => v === null || /^[+\d\s\-()]{7,30}$/.test(v),
    "Please enter a valid phone number."
  ),
  profile_image: optionalTrimmed(500),
});

export const academicStepSchema = z.object({
  college_name: z
    .string()
    .trim()
    .min(2, "Please enter your college or university name.")
    .max(160, "College name cannot exceed 160 characters."),
  course_name: z
    .string()
    .trim()
    .min(2, "Please enter your course or programme name.")
    .max(140, "Course name cannot exceed 140 characters."),
  degree_type: z
    .string()
    .trim()
    .min(2, "Please select your degree type.")
    .max(80),
  department: z
    .string()
    .trim()
    .min(2, "Please enter your department or major.")
    .max(120, "Department cannot exceed 120 characters."),
  course_duration_years: z.coerce
    .number()
    .int("Duration must be a whole number of years.")
    .min(1, "Duration must be at least 1 year.")
    .max(8, "Duration cannot exceed 8 years."),
});

export const progressStepSchema = z.object({
  current_academic_year: z.coerce
    .number()
    .int("Current year must be a whole number.")
    .min(1, "Academic year must be at least 1.")
    .max(8, "Academic year cannot exceed 8."),
  expected_graduation_year: z.coerce
    .number()
    .int("Graduation year must be a whole number.")
    .min(2000, "Enter a valid graduation year.")
    .max(2100, "Enter a valid graduation year."),
});

export const developmentStepSchema = z.object({
  skills: z
    .array(z.string().trim().min(1).max(60))
    .max(30, "You can list up to 30 skills."),
  interests: z
    .array(z.string().trim().min(1).max(60))
    .max(30, "You can list up to 30 interests."),
  career_goals: optionalTrimmed(1500),
});

export const profileUpdateSchema = z
  .object({
    full_name: z.string().trim().min(2).max(120).optional(),
    phone: optionalTrimmed(30).refine(
      (v) => v === null || v === undefined || /^[+\d\s\-()]{7,30}$/.test(v),
      "Please enter a valid phone number."
    ),
    profile_image: optionalTrimmed(500),
    college_name: optionalTrimmed(160),
    course_name: optionalTrimmed(140),
    degree_type: optionalTrimmed(80),
    department: optionalTrimmed(120),
    course_duration_years: optionalInt(1, 8, "Course duration"),
    current_academic_year: optionalInt(1, 8, "Current academic year"),
    expected_graduation_year: optionalInt(2000, 2100, "Expected graduation year"),
    skills: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    interests: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    career_goals: optionalTrimmed(1500),
    onboarding_completed: z.boolean().optional(),
  })
  .refine(
    (data) => {
      if (
        data.current_academic_year != null &&
        data.course_duration_years != null
      ) {
        return data.current_academic_year <= data.course_duration_years;
      }
      return true;
    },
    {
      message: "Current academic year cannot exceed course duration.",
      path: ["current_academic_year"],
    }
  );

export const taskCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Task title is required.")
    .max(200, "Task title cannot exceed 200 characters."),
  description: optionalTrimmed(2000),
  due_date: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? null : v),
    z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format for due date.")
      .optional()
      .nullable()
  ),
  client_request_id: z.string().trim().max(100).optional(),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type TaskCreateInput = z.infer<typeof taskCreateSchema>;
