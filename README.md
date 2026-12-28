# STUDENT 360
### An Intelligent Student Development & Career Management Platform

**STUDENT 360** is an AI-powered, voice-first student development platform designed to bring academic planning, career preparation, skill development, research discovery, and productivity management into one unified digital ecosystem.

Built to support students throughout their higher education journey, the platform combines intelligent assistance, personalized recommendations, secure cloud infrastructure, and integrated student tools to help users organize their goals and make informed academic and professional decisions.

**Live Application:** https://student360-liard.vercel.app

---

## Key Features

### 1. Student Profile & Personalized Dashboard
- Secure student registration and authentication.
- Guided onboarding and academic profile management.
- Centralized dashboard with profile readiness, tasks, deadlines, and activity summaries.
- Persistent cloud-based student information.
- Account settings and security management.

### 2. JARVIS — Intelligent Voice Assistant
JARVIS is the central voice interaction and execution layer of STUDENT 360.

- Voice-based navigation and supported task execution.
- Natural voice commands for accessing platform features.
- Resume creation, upload, and analysis commands.
- Learning recommendations and progress assistance.
- Project and GitHub integration commands.
- Productivity and deadline assistance.
- Confirmation before sensitive or data-changing actions.
- Hybrid AI architecture combining local processing with Google Gemini.

JARVIS uses browser speech capabilities and requires a supported, active browser environment for automatic wake-word listening.

### 3. Resume & Career Development
- Structured resume builder with 11 sections.
- Multiple professional resume templates.
- PDF-ready printing and export.
- AI-powered resume evaluation.
- Job description matching with explainable results.
- Matching and missing skill identification.
- Role-based skill gap analysis.
- Career improvement recommendations.

### 4. Learning & Skill Development
- Curated external learning resource catalogue.
- Personalized learning recommendations.
- Career learning roadmaps.
- Learning goals and progress tracking.
- Bookmarks and custom learning resources.
- Completion history and learning plan management.

### 5. Projects & Professional Portfolio
- Project creation and management.
- Technical stack, contributions, outcomes, and project documentation.
- Secure project file storage.
- GitHub account integration through OAuth.
- Real repository discovery and metadata-based analysis.
- Public portfolio generation with configurable privacy controls.
- Individual project publication controls.

### 6. Productivity Management
- Task and deadline management.
- Priority-based task organization.
- Daily and weekly scheduling.
- Schedule conflict prevention.
- Focus timer with elapsed-time tracking.
- Productivity progress monitoring.

### 7. Scholarships & Government Schemes
- References to government, foundation, and institutional scholarship portals.
- Eligibility assessment based on available student information.
- Application tracking.
- Document checklists and application notes.
- Support for identifying potentially suitable opportunities.

### 8. Career & Professional Opportunities
- Internship and job opportunities.
- Hackathons and competitions.
- Fellowships and student programmes.
- Industry challenges.
- Skill-overlap-based relevance scoring.
- Multi-stage application tracking.

### 9. Research & Innovation
- Scholarly discovery through OpenAlex, Crossref, and arXiv.
- Research paper discovery and reading lists.
- Saved papers and research collections.
- Literature notes.
- Research idea management.
- AI-assisted abstract explanations.

### 10. Higher Education Guidance
- Postgraduate education and examination resources.
- University and programme discovery.
- Application and examination timeline tracking.
- Trusted academic verification requirements.
- Access restricted to eligible, verified final-year students.

Higher Education access is protected through server-side authorization, database policies, and verification controls. Self-reported academic status alone does not grant access.

---

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | Next.js App Router, React, TypeScript |
| Styling | Tailwind CSS |
| Icons | Lucide React |
| Backend | Next.js Server-side API Routes |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| File Storage | Supabase Storage |
| Database Security | PostgreSQL Row Level Security |
| Artificial Intelligence | Google Gemini API |
| Voice Interaction | Web Speech API |
| Document Processing | unpdf, Mammoth |
| GitHub Integration | GitHub OAuth and GitHub API |
| Research Discovery | OpenAlex, Crossref, arXiv |
| Deployment | Vercel |

---

## AI Architecture

STUDENT 360 uses a hybrid AI architecture designed to balance responsiveness, efficiency, and reliability.

**Local-first processing**
- Deterministic command recognition.
- Resume document extraction.
- Structured resume parsing.
- Job description and skill comparisons.
- Eligibility calculations.
- Navigation and supported actions.

**Gemini-powered intelligence**
- Contextual voice assistance.
- Resume evaluation.
- Qualitative career recommendations.
- Learning guidance.
- Research abstract explanations.

The shared AI orchestration layer prioritizes JARVIS interactions over background student analysis and includes request limiting, caching, deduplication, and error handling.

---

## Security & Privacy

Security is integrated throughout the application architecture.

- Supabase authentication and server-side session verification.
- PostgreSQL Row Level Security for student-owned records.
- Server-side authorization for protected operations.
- Private storage for uploaded documents and project attachments.
- Encrypted GitHub OAuth token storage using AES-256-GCM.
- Secure OAuth state validation.
- Configurable public portfolio visibility.
- Restricted access to academic verification information.
- Server-only handling of sensitive API credentials.
- Confirmation controls for sensitive actions.

---

## Application Architecture

STUDENT 360 follows a modular architecture:

1. **Presentation Layer:** Responsive Next.js and React interface.
2. **Application Layer:** Server-side APIs and business logic.
3. **Data Layer:** Supabase PostgreSQL and private cloud storage.
4. **Intelligence Layer:** JARVIS, local-first processing, and Gemini orchestration.
5. **Integration Layer:** GitHub OAuth and external learning, research, and opportunity sources.

---

## Deployment

STUDENT 360 is deployed using Vercel with Supabase Cloud as its backend infrastructure.

**Production URL:** https://student360-liard.vercel.app

The application is accessible through desktop and mobile browsers without requiring the development machine to remain online.

---

## Local Development Setup

### Prerequisites
- Node.js
- npm
- A Supabase Cloud project
- Google Gemini API key
- GitHub OAuth application (for GitHub integration)

### Installation

```bash
git clone https://github.com/Nithish-Ranjan/Student-360.git

cd Student-360

npm install
```

### Environment Configuration

Create a `.env.local` file using `.env.example` as a reference.

Configure the required Supabase, Gemini, GitHub OAuth, and application environment variables.

Never commit `.env.local` or expose private credentials.

### Development

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### Validation

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

---

## Production Validation

The production deployment has undergone automated validation.

| Verification | Result |
|---|---|
| TypeScript checks | Passed |
| Automated tests | 59 / 59 passed |
| Production build | Passed |
| Supabase health endpoint | Passed |
| Protected route checks | Passed |
| API authentication checks | Passed |
| Production asset checks | Passed |
| Secret exposure scan | Passed |

Interactive authenticated workflows, including GitHub OAuth, resume upload, and JARVIS microphone execution, require separate real-user verification.

---

## Project Objective

STUDENT 360 aims to simplify the student development journey by integrating academic organization, career preparation, learning, research, opportunities, and intelligent assistance into one accessible platform.

Rather than relying on disconnected applications, students can manage important aspects of their academic and professional growth through a unified environment.

**STUDENT 360 — One Platform. Every Step Forward.**
