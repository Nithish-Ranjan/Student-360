export type DegreeType =
  | "Diploma"
  | "Bachelor's (B.Tech / B.E.)"
  | "Bachelor's (B.Sc / B.A / B.Com)"
  | "Integrated Master's"
  | "Master's (M.Tech / M.Sc / M.A / MBA)"
  | "Doctoral (Ph.D.)"
  | "Other";

export const DEGREE_TYPE_OPTIONS: { value: DegreeType; label: string; typicalDuration: number }[] = [
  { value: "Diploma", label: "Diploma", typicalDuration: 3 },
  { value: "Bachelor's (B.Tech / B.E.)", label: "Bachelor's (B.Tech / B.E.)", typicalDuration: 4 },
  { value: "Bachelor's (B.Sc / B.A / B.Com)", label: "Bachelor's (B.Sc / B.A / B.Com)", typicalDuration: 3 },
  { value: "Integrated Master's", label: "Integrated Master's", typicalDuration: 5 },
  { value: "Master's (M.Tech / M.Sc / M.A / MBA)", label: "Master's (M.Tech / M.Sc / M.A / MBA)", typicalDuration: 2 },
  { value: "Doctoral (Ph.D.)", label: "Doctoral (Ph.D.)", typicalDuration: 4 },
  { value: "Other", label: "Other", typicalDuration: 4 },
];

export type AcademicVerificationStatus =
  | "unverified"
  | "pending"
  | "verified"
  | "rejected"
  | "requires_correction";

export interface StudentProfile {
  id: string;
  full_name: string;
  email: string;
  profile_image: string | null;
  phone: string | null;
  college_name: string | null;
  course_name: string | null;
  degree_type: string | null;
  department: string | null;
  course_duration_years: number | null;
  current_academic_year: number | null;
  expected_graduation_year: number | null;
  academic_verification_status?: AcademicVerificationStatus;
  academic_verified_at?: string | null;
  academic_verification_source?: string | null;
  academic_verification_reference?: string | null;
  academic_verification_notes?: string | null;
  skills: string[];
  interests: string[];
  career_goals: string | null;
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

export type TaskStatus = "pending" | "in_progress" | "completed";
export type TaskPriority = "low" | "medium" | "high";

export interface StudentTask {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: TaskStatus;
  priority?: TaskPriority;
  category?: string;
  is_deadline?: boolean;
  completed_at?: string | null;
  client_request_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfileCompletion {
  percentage: number;
  completedCount: number;
  totalCount: number;
  missingFields: { key: keyof StudentProfile; label: string }[];
}
