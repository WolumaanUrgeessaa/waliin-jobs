# CODEX MASTER PROMPT — WALIIN JOBS PREMIUM EXPANSION

## 1. Project Objective

Upgrade the existing **Waliin Jobs** platform by updating its current feature development plan and introducing a comprehensive Premium ecosystem for both candidates and employers.

This is an existing project. Do not rebuild it from scratch.

Your responsibilities are to:

1. Audit the existing codebase, architecture, features, database, development documentation and roadmap.
2. Update the existing feature plan to include the new Premium ecosystem.
3. Establish a structured, phased implementation roadmap.
4. Implement the planned features **one by one**, starting with the highest-priority feature.
5. Maintain existing functionality, UI consistency, security, performance and coding standards.

The goal is to transform Waliin Jobs from a conventional job portal into an AI-powered career development and recruitment platform.

---

## 2. Mandatory Development Rules

Before writing or modifying code:

- Thoroughly inspect the existing codebase.
- Identify the existing frontend, backend, database, authentication, authorization, AI integrations, UI framework and architecture.
- Read existing project documentation, development plans, task lists and implementation guides.
- Identify already implemented features and avoid duplicating them.
- Reuse existing components, services, models, APIs and architectural patterns where appropriate.
- Do not replace the existing architecture without a justified technical reason.
- Do not remove, disable or regress existing functionality.
- Preserve the existing UI design system and improve it consistently where necessary.
- Do not introduce unnecessary dependencies.
- Ensure that candidate and employer features are protected by the correct permissions.
- Implement subscription entitlements through centralized, reusable logic.
- Avoid hardcoded Premium access checks scattered throughout the codebase.
- Maintain database migration compatibility and data integrity.
- Do not use mock data as a replacement for real functionality in production features.
- Do not claim a feature is completed when it is only a UI prototype.
- Do not implement all features in a single massive development operation.

If the project already contains a feature, improve or extend it rather than creating a competing implementation.

---

## 3. Phase One — Codebase Audit and Premium Feature Plan

Before implementation, perform a complete project audit.

### A. Audit the existing system

Inspect:

- Project structure.
- Frontend architecture.
- Backend architecture.
- Database schema.
- Authentication and authorization.
- Candidate and employer dashboards.
- Job posting and application workflows.
- Existing AI integrations.
- Existing subscription or payment functionality.
- Existing CV and document functionality.
- Notification systems.
- Admin panel.
- API endpoints.
- Existing development plans and documentation.
- Testing infrastructure.

### B. Update the existing development plan

Update the existing feature plan, roadmap, backlog or project documentation.

Do not create a redundant plan if an existing plan is already maintained. Extend and reorganize it.

The updated plan must contain:

- Premium product overview.
- Candidate Premium feature specifications.
- Employer Premium feature specifications.
- Feature priorities.
- Implementation phases.
- Technical dependencies.
- Database requirements.
- API requirements.
- UI requirements.
- AI provider integration requirements.
- Security and privacy requirements.
- Subscription and entitlement requirements.
- Testing and acceptance criteria.
- Implementation status tracking.
- Known risks and limitations.

Create or update supporting documentation when appropriate, using the project's existing documentation conventions.

Suggested documentation topics:

- Premium Product Specification.
- Premium Implementation Roadmap.
- AI Integration Architecture.
- Subscription Entitlements.
- AI Assessment and Voice Interview Architecture.
- Implementation Progress Tracker.

### C. Create a development task tracker

Track each feature using the following status:

- Planned
- In Progress
- Implemented
- Testing
- Completed
- Blocked

Each task must have:

- Feature name.
- User type.
- Priority.
- Scope.
- Dependencies.
- Implementation status.
- Acceptance criteria.
- Testing status.

<text color="success" weight="medium">Phase One must be completed before beginning feature implementation.</text>

---

## 4. Phase Two — Candidate Premium Features (Waliin Pro)

Build a dedicated Premium experience for job seekers.

### Feature C1 — AI CV Builder & Professional CV Studio

Develop a comprehensive AI-powered CV creation and management system.

Requirements:

- Create and edit professional CVs.
- Support multiple CV profiles.
- Generate CVs from candidate profile data.
- Allow manual editing.
- Generate and rewrite CV sections using AI.
- Improve grammar, clarity and professionalism.
- Optimize CVs against specific job vacancies.
- Analyze CV ATS compatibility.
- Identify missing skills and keywords.
- Provide CV quality scores and recommendations.
- Offer professional templates.
- Support CV previews.
- Support PDF exports and other existing supported formats.
- Save CV versions.
- Maintain candidate ownership and privacy.
- Provide a seamless CV selection workflow when applying for jobs.

### Feature C2 — AI Job-Specific Application Letter Generator

Develop an AI-powered application letter generation system.

The system must use:

- Candidate profile.
- Candidate CV.
- Candidate work experience.
- Candidate skills.
- Education.
- Certifications.
- Job title.
- Job description.
- Employer information.
- Required qualifications.

Requirements:

- Generate vacancy-specific application letters.
- Allow regeneration.
- Allow editing before saving.
- Support professional writing styles.
- Save generated letters.
- Download or export letters.
- Generate letters for individual applications.
- Avoid inventing qualifications or work experience.
- Provide a useful fallback when candidate information is incomplete.

### Feature C3 — AI Job Match Intelligence

Develop advanced candidate-to-vacancy matching.

Requirements:

- Match candidates against job requirements.
- Analyze skills, experience, education and qualifications.
- Explain why the candidate matches.
- Identify missing or weak requirements.
- Recommend improvements.
- Provide structured match scores.
- Recommend relevant vacancies.
- Integrate with candidate job discovery.

Match scores must be transparent and explainable, not presented as guarantees of employment.

### Feature C4 — Application Intelligence Dashboard

Develop a Premium application tracking and analytics dashboard.

Requirements:

- Track applications across the platform.
- Application status history.
- Application timeline.
- Employer response status.
- Interview and assessment tracking.
- Application statistics.
- Response rate analytics.
- Application conversion insights.
- Job search activity.
- Personalized improvement recommendations.

Integrate with the existing application system.

### Feature C5 — AI Interview Coach

Develop an AI-powered interview preparation system.

Requirements:

- Generate interview questions based on job vacancies.
- Generate technical and behavioral questions.
- Support situational questions.
- Support mock interview sessions.
- Generate suggested answer structures.
- Use the STAR framework when relevant.
- Evaluate submitted practice answers.
- Provide improvement feedback.
- Support interview preparation by job category and experience level.

### Feature C6 — Featured Candidate & Profile Visibility

Develop Premium candidate visibility features.

Requirements:

- Premium candidate badge.
- Featured candidate placement.
- Search visibility enhancements.
- Candidate profile promotion.
- Profile visibility analytics.
- Recruiter discovery.
- Candidate visibility controls.
- Optional promotional credits or entitlement-based promotion.

Featured visibility must not guarantee hiring or override employer eligibility criteria.

### Feature C7 — Professional Digital Portfolio

Develop a professional portfolio system.

Requirements:

- Portfolio profile.
- Projects.
- Skills.
- Work samples.
- Certifications.
- Achievements.
- Professional biography.
- Shareable portfolio URL.
- Privacy controls.
- Portfolio visibility settings.

### Feature C8 — Skill Gap & Career Roadmap

Develop career intelligence tools.

Requirements:

- Analyze candidate skills.
- Compare skills against target vacancies.
- Identify missing skills.
- Recommend training.
- Recommend certifications.
- Provide career development milestones.
- Recommend career progression pathways.

### Additional candidate Premium features

Include in the roadmap and implement according to priority:

- Advanced job alerts.
- Unlimited or expanded saved searches.
- Profile visitor analytics where privacy permits.
- Application follow-up assistant.
- Career document generator.
- Application deadline reminders.
- Salary intelligence where sufficient reliable data exists.
- Recruiter invitation access.
- Confidential job search and employer visibility controls.

---

## 5. Phase Three — Employer Premium Features (Waliin Recruiter Pro)

Build a dedicated Premium recruitment workspace for employers.

### Feature E1 — Advanced Applicant Tracking System (ATS)

Develop or enhance the employer recruitment pipeline.

Requirements:

- Vacancy-specific applicant pipeline.
- Custom recruitment stages.
- Candidate status management.
- Shortlisting.
- Interview management.
- Assessment management.
- Offer management.
- Rejection management.
- Candidate notes.
- Hiring team collaboration.
- Candidate activity timeline.
- Recruitment history.
- Pipeline analytics.

Integrate with the existing application workflow.

### Feature E2 — AI Candidate Screening & Ranking

Develop AI-assisted candidate screening.

Requirements:

- Analyze candidates against vacancy requirements.
- Analyze skills.
- Analyze experience.
- Analyze education and qualifications.
- Analyze relevant certifications.
- Identify relevant experience.
- Generate explainable candidate match reports.
- Provide evidence supporting the match.
- Identify gaps against requirements.
- Allow recruiter review and comparison.
- Integrate with the ATS.

AI screening must not automatically discriminate against candidates or make unreviewable employment decisions.

Do not use protected or sensitive characteristics as ranking factors.

### Feature E3 — AI Interview Question Generator

Develop a vacancy-specific AI interview question generation engine.

Inputs must include:

- Job title.
- Job description.
- Required skills.
- Required qualifications.
- Candidate CV.
- Candidate work experience.
- Candidate seniority or experience level.
- Interview type.
- Interview language.
- Assessment objectives.

Requirements:

- Generate technical interview questions.
- Generate behavioral interview questions.
- Generate situational questions.
- Generate competency-based questions.
- Generate experience-specific questions.
- Generate candidate-specific questions.
- Generate evaluation criteria.
- Generate scoring rubrics.
- Generate suggested answers or expected answer elements for interviewer reference.
- Allow question editing.
- Allow regeneration.
- Allow question selection.
- Save interview question sets.
- Allow questions to be assigned to individual candidates.
- Integrate with the employer interview workflow.

Experience levels should be configurable, such as:

- Entry-level.
- Junior.
- Mid-level.
- Senior.
- Expert.
- Management.

Do not assume all industries use the same seniority definitions.

### Feature E4 — AI Voice Interview & Assessment Engine

Develop an interactive AI-powered voice interview system.

This is a major Premium feature and must be implemented in a dedicated development phase.

#### Language support

- English.
- Amharic.
- Afaan Oromo.

#### Employer configuration

Employers must be able to:

- Select the vacancy.
- Select candidates.
- Generate interview questions.
- Edit questions.
- Select assessment language.
- Configure the interview.
- Set the number of questions.
- Configure response duration.
- Configure preparation time where appropriate.
- Configure assessment criteria.
- Select interview type.
- Review the assessment before publishing.
- Invite candidates.
- Track assessment completion.

#### Candidate interview experience

Candidates must be able to:

- Access the assessment securely.
- Read or hear the question.
- Record voice responses.
- Submit answers.
- Navigate according to configured interview rules.
- Receive clear instructions.
- See progress.
- Complete the interview.
- Receive confirmation of submission.

#### AI assessment requirements

- Speech-to-text transcription.
- Multilingual transcription.
- Structured answer evaluation.
- Question-specific scoring rubrics.
- Evidence-based feedback.
- Response summaries.
- Interview completion tracking.
- Employer review dashboard.
- Audio playback where permitted.
- Transcript review.
- Evaluation explanations.
- Assessment reporting.

#### Language and fairness requirements

- Test English, Amharic and Afaan Oromo independently.
- Do not score candidates based on accent, vocal characteristics, perceived personality or irrelevant speech patterns.
- Assess answer content against explicit criteria.
- Clearly indicate when transcription or AI evaluation confidence is low.
- Provide employer review and correction workflows.
- Do not present AI scores as objectively definitive.
- Provide accessible alternatives where voice assessment is unsuitable.
- Obtain appropriate consent for audio recording, storage and processing.
- Define retention and deletion policies.

#### Technical architecture

Design a scalable voice assessment architecture using the existing project stack.

Consider:

- Audio recording.
- Secure audio upload.
- Audio storage.
- Speech-to-text.
- AI question orchestration.
- AI evaluation.
- Transcript storage.
- Assessment records.
- Background processing where needed.
- Audio access permissions.
- Processing failures.
- Retry mechanisms.
- Usage tracking.
- Cost monitoring.
- Consent.
- Data retention.
- Deletion.

Do not implement the entire voice assessment engine in one operation. Break it into manageable tasks with dependencies and testing.

### Feature E5 — AI Form & Assessment Builder

Develop a configurable recruitment form and assessment builder.

#### Form builder requirements

- Drag-and-drop form builder where supported by the existing architecture.
- Reusable form templates.
- Custom fields.
- Candidate information collection.
- Assessment questionnaires.
- Required and optional fields.
- Multiple question types.
- Text fields.
- Long text.
- Multiple-choice.
- Single-choice.
- Checkbox.
- Numeric.
- Rating and scoring.
- File upload where permitted.
- Conditional questions.
- Form validation.
- Form preview.
- Save and edit.
- Duplicate forms.
- Shareable assessment links.
- Candidate submission tracking.

#### AI form generation

Allow employers to generate forms using AI.

Inputs may include:

- Vacancy.
- Job description.
- Skills.
- Candidate requirements.
- Assessment objectives.
- Assessment type.
- Desired question count.
- Question formats.
- Evaluation criteria.

AI must be able to:

- Generate screening questions.
- Generate technical assessment questions.
- Generate competency questions.
- Generate candidate information forms.
- Generate evaluation rubrics.
- Suggest appropriate question types.
- Generate conditional logic suggestions.
- Generate scoring criteria.

AI-generated forms must remain editable before publishing.

#### Integration requirements

- Integrate with the vacancy system.
- Integrate with candidate applications.
- Integrate with the ATS.
- Integrate with the interview and assessment workflow.
- Store form submissions securely.
- Support evaluation and reporting.

### Feature E6 — Job Pinning & Priority Placement

Develop Premium vacancy pinning and promotional placement.

Requirements:

- Employers can pin eligible job vacancies.
- Pinned vacancies appear at the top of relevant job listings where configured.
- Support pinning duration.
- Support promotional credits or entitlement-based pinning.
- Support subscription limits.
- Support pin expiration.
- Support pin renewal.
- Support featured or sponsored labels.
- Support relevant search and category listings.
- Track pin impressions.
- Track vacancy clicks.
- Track applications generated.
- Track promotion performance.
- Support employer promotion management.

#### Admin controls

- Configure pin duration.
- Configure pricing or credits.
- Configure subscription entitlements.
- Manage promotional placement rules.
- Monitor promoted vacancies.
- Prevent abuse.
- Ensure sponsored placement is clearly labeled.
- Control promotion inventory where applicable.

Do not manipulate search ranking in ways that mislead candidates.

### Feature E7 — Employer Talent Search

Develop a searchable candidate talent database.

Requirements:

- Search candidates.
- Filter by skills.
- Filter by experience.
- Filter by education.
- Filter by certifications.
- Filter by location.
- Filter by industry.
- Filter by career preferences.
- Filter by availability where candidates voluntarily provide it.
- Save searches.
- Save candidates.
- Create talent pools.
- Candidate discovery.
- Candidate profile access controls.
- Contact or invitation workflow.

Only candidates who have permitted appropriate profile visibility should be discoverable.

### Feature E8 — Recruitment Analytics

Develop a recruitment analytics dashboard.

Requirements:

- Vacancy performance.
- Application volume.
- Application conversion.
- Shortlisting metrics.
- Interview metrics.
- Time-to-hire.
- Time-to-shortlist.
- Recruitment funnel.
- Recruitment source performance.
- Recruiter activity.
- Candidate assessment metrics.
- Hiring pipeline bottlenecks.
- Reporting and exports.

### Feature E9 — Recruitment Automation

Develop employer recruitment automation.

Requirements:

- Automated application acknowledgements.
- Interview invitations.
- Interview reminders.
- Assessment reminders.
- Candidate status notifications.
- Reusable communication templates.
- Trigger-based workflows.
- Automated workflow configuration.
- Notification history.
- Failure handling.

Automation must respect candidate status, employer configuration and notification preferences.

### Additional employer Premium features

Include in the roadmap and implement according to priority:

- Interview collaboration.
- Shared interviewer scorecards.
- Candidate comparison.
- Talent pool management.
- Candidate CRM.
- Candidate rediscovery.
- AI job description generator.
- AI interview evaluation rubric generator.
- Bulk applicant management.
- Employer branding.
- Private job postings.
- Recruitment SLA tracking.
- Hiring forecasts.
- Team workspace.
- Role-based team permissions.
- Audit trails.
- Advanced recruitment reports.

---

## 6. Phase Four — AI Provider Integration & Orchestration

Audit and consolidate existing AI integrations.

The platform should support the existing or planned AI providers:

- OpenAI.
- Google Gemini.
- Groq.

Do not independently implement separate AI integrations for each feature.

Develop or improve a centralized AI service that can be reused across the platform.

### AI service requirements

- Centralized provider configuration.
- Provider-specific adapters.
- Model configuration.
- Task-based routing.
- Prompt management.
- Structured output validation.
- Retry handling.
- Provider fallback.
- Error handling.
- Rate limiting.
- Usage tracking.
- Cost tracking where available.
- AI usage limits.
- Subscription-aware usage controls.
- Logging without exposing sensitive candidate data.
- Secure API key management.
- Admin configuration.
- Monitoring.

### AI use cases

The centralized AI service must support:

- CV generation.
- CV optimization.
- Application letter generation.
- Job matching.
- Candidate screening.
- Interview question generation.
- Voice assessment evaluation.
- Form generation.
- Interview coaching.
- Job description generation.
- Recruitment analytics summaries.

### Provider selection

Select the appropriate provider based on:

- Task requirements.
- Structured output capability.
- Availability.
- Quality.
- Latency.
- Cost.
- Language capability.
- Configured admin preferences.

Do not hardcode provider selection into individual UI components.

---

## 7. Phase Five — Premium Subscription & Entitlement System

Audit the existing subscription and payment implementation before introducing changes.

Develop or extend a centralized Premium entitlement system.

### Candidate plans

Suggested product tiers:

- Free.
- Pro.
- Elite, if justified by the existing business model.

### Employer plans

Suggested product tiers:

- Basic.
- Pro.
- Enterprise.

Do not assume these tier names or prices are finalized.

### Entitlement management

The system should centrally control:

- AI usage limits.
- CV creation limits.
- CV optimization limits.
- Application letter generation.
- AI interview coaching.
- Candidate profile promotion.
- Job pinning.
- Number of promoted jobs.
- AI candidate screening.
- AI interview question generation.
- Voice assessment usage.
- Form builder access.
- Talent search.
- Analytics access.
- Recruitment automation.
- Team access.
- Exports.
- Saved searches.
- Premium visibility.

### Subscription requirements

- Feature entitlements.
- Usage quotas.
- Usage tracking.
- Subscription expiration.
- Renewal handling.
- Upgrade and downgrade handling.
- Grace period where applicable.
- Admin management.
- Usage history.
- Subscription status.
- Payment integration compatibility.
- Plan configuration.

Ensure entitlement checks occur on the backend, not only on the frontend.

---

## 8. Phase Six — Security, Privacy & Quality

Every feature must meet the existing project's security and quality standards.

### Security

- Role-based access control.
- Backend authorization.
- Secure API endpoints.
- Input validation.
- File upload validation.
- Secure audio handling.
- Secure document handling.
- Protection against unauthorized candidate data access.
- Protection against unauthorized employer data access.
- Secure AI provider keys.
- Rate limiting.
- Audit logging where appropriate.
- Secure assessment invitation links.
- Expiration and revocation of assessment links where applicable.

### Privacy

- Candidate consent.
- AI processing disclosure.
- Audio recording consent.
- Data retention policy.
- Data deletion workflows.
- Candidate privacy controls.
- Employer access restrictions.
- Responsible handling of personal data.

### Quality

- Unit tests.
- Integration tests.
- API tests.
- UI tests where supported.
- Database migration tests.
- Subscription entitlement tests.
- AI service tests.
- Voice assessment tests.
- Multilingual tests.
- Regression tests.

---

## 9. Phase Seven — Implementation Execution

After completing Phase One, begin implementation.

### Implementation order

#### Sprint 1 — Candidate AI Document Studio

1. Centralized AI service audit and preparation.
2. AI CV Builder.
3. AI CV optimization.
4. Job-specific application letter generator.
5. CV version management.
6. Document export.
7. Testing.

#### Sprint 2 — Candidate Intelligence

1. Job match score.
2. Match explanation.
3. Application intelligence dashboard.
4. Smart job recommendations.
5. Testing.

#### Sprint 3 — Employer Recruitment Foundation

1. ATS improvements.
2. Applicant pipeline.
3. Candidate notes and activity.
4. Candidate comparison.
5. Testing.

#### Sprint 4 — Employer AI Screening & Interview

1. AI candidate screening.
2. AI interview question generator.
3. Interview rubrics.
4. Interview workflow integration.
5. Testing.

#### Sprint 5 — AI Form & Assessment Builder

1. Form builder foundation.
2. Form templates.
3. Assessment question types.
4. AI form generation.
5. Assessment scoring.
6. Candidate assessment workflow.
7. Testing.

#### Sprint 6 — AI Voice Interview

1. Voice interview architecture.
2. Interview configuration.
3. Candidate interview interface.
4. Audio recording and submission.
5. English transcription and assessment.
6. Amharic transcription and assessment.
7. Afaan Oromo transcription and assessment.
8. Employer review dashboard.
9. Testing and quality validation.

#### Sprint 7 — Premium Employer Visibility

1. Job pinning.
2. Promotional credits or entitlements.
3. Pin expiration.
4. Featured job placement.
5. Promotion analytics.
6. Testing.

#### Sprint 8 — Candidate Premium Visibility

1. Featured candidate.
2. Candidate visibility controls.
3. Recruiter discovery integration.
4. Profile visitor analytics where permitted.
5. Testing.

#### Sprint 9 — Employer Talent Intelligence

1. Talent search.
2. Talent pools.
3. Candidate rediscovery.
4. Recruitment analytics.
5. Testing.

#### Sprint 10 — Advanced Premium Ecosystem

1. AI Interview Coach.
2. Digital portfolio.
3. Skill gap analysis.
4. Career roadmap.
5. Recruitment automation.
6. Interview collaboration.
7. Advanced reports.
8. Testing.

This sprint sequence is a proposed starting point. Adjust it after auditing existing implementation, dependencies and team capacity. Do not unnecessarily delay a feature that already has its dependencies satisfied.

### Current implementation tracker (updated 2026-12-10)

Phase One audit is already represented by `IMPLEMENTATION_PLAN.md`, `Docs/Features Plan/Consolidated Feature Gap Report.md`, and `Docs/Whole System Status Report.md`; this plan remains the feature specification rather than a duplicate audit.

| Sprint item | User | Priority | Status | Existing implementation / remaining work |
|---|---|---:|---|---|
| Central AI service preparation | Candidate and employer | P0 | Partial | Shared Gemini/Groq request service, retry/fallback, structured output, consent-gated candidate use and usage logging exist. An OpenAI adapter, task-based routing configuration and cost accounting remain. |
| C1 — CV Builder and Studio | Candidate | P0 | Partial; active | Profile-based generation, multiple saved versions, structured editing of candidate details and CV sections (with advanced JSON access), templates, AI suggestions for summaries and individual work-experience descriptions, formatted HTML preview/print-to-PDF, application CV selection and premium-gated heuristic vacancy/title keyword analysis plus a transparent CV quality checklist exist. Remaining: further regression verification and any product-specific quality/ATS additions. The analysis endpoint requires `advanced_cv_optimization`. |
| C2 — Application letter generator | Candidate | P0 | Partial; active | Deterministic vacancy-specific drafts support formal, warm and concise styles; candidates can edit/save, use consent-gated AI suggestions, regenerate after confirming replacement, and generate from an owned application detail page. Letters can be linked to the application record. Remaining: further regression verification and application-flow polish. |
| C3 — Job match intelligence | Candidate | P1 | Completed | Transparent deterministic score breakdown; profile evidence across skills, work, education, certifications, projects, achievements and languages; explicit qualification mentions compared with saved education/certifications; experience-level reference with a no-data state; factual improvement guidance; candidate-facing detail and top-five recommendations. Recommendations rank by score, then recency, link to active approved vacancy details and exclude already applied vacancies. Score weights are unchanged; qualification and seniority evidence do not decide eligibility. Backend integration coverage verifies matched and missing qualifications, incomplete profile behavior, recommendation cap/order and applied-job exclusion. |
| C4 — Application intelligence | Candidate | P1 | Completed | Existing application list, status history, detail timeline, interviews and reminders remain the source of truth. Premium dashboard/API adds staff-recorded response rate/time, assessment/interview/offer/hire conversions, status distribution, upcoming interviews, recent status timeline, outcome distinctions, 30-day job-search activity, and profile-specific next steps. Search telemetry stores per-day counts and keyword-presence only; raw query text is never sent or stored. Integration tests cover Premium gating, recorded response semantics, assessments/interviews, zero-denominator rates, search aggregation and rejection of raw query fields. With no employer account model, response metrics explicitly use ADMIN/EDITOR history as a staff-recorded tracker proxy, not verified employer communications. |
| C5 — AI Interview Coach | Candidate | P1 | Completed | Candidate workspace provides vacancy-specific question sets or job title/category practice, technical/behavioral/situational types, experience-level targeting, answer structures and STAR guidance, per-answer AI feedback with a 1–5 practice rubric, and multi-question sessions. Both endpoints require the centralized `interview_preparation` entitlement, candidate AI consent, the shared daily AI cap and request rate limit. Session answers are kept only in page memory; AI request logs store operation metadata/hashes, not question or answer text. Provider output is schema-validated; scores are coaching guidance, not hiring predictions. Verification: focused coach tests 3/3; profile/AI integration regression 11/11; backend TypeScript and changed-file lint pass; frontend TypeScript and coach-page lint pass; webpack production build passes (default Turbopack build stalled); built route responds 200 and unauthenticated API probes return 401. Backend health and readiness both return 200. No DB migration was needed. The backend package build stalls at Prisma client generation in this environment despite backend TypeScript checks passing. |
| C6 — Featured Candidate & Profile Visibility | Candidate | P1 | Completed; promotion credits planned | Candidate-controlled private-by-default discovery, opt-in recruiter directory, privacy-filtered profile pages, Premium featured labels and globally featured-first pagination are implemented. Owner analytics show daily anonymous directory impressions and full-profile views for 30 days. Migration and running-stack checks are complete. Optional promotional credits remain planned until product rules are defined. |
| C7 — Professional Digital Portfolio | Candidate | P1 | Completed | Shareable public portfolio with a separate private-by-default visibility toggle, unique candidate-selected slug, clipboard link, and biography, skills, work samples/projects, experience, education, certifications, achievements, and languages built from existing profile data. Public API redacts contact patterns, validates external URLs, and excludes account/email, CV, application and AI records. Migration applied; refreshed API/web containers healthy and portfolio route verified. |
| C8 — Skill Gap & Career Roadmap | Candidate | P1 | Partially implemented | Candidate-only `/career/roadmap` compares an active approved target vacancy against the saved profile, shows transparent text gaps with a caution that missing wording is not proof of a skill deficit, and provides general training guidance, certification decision guidance, milestones, and an exploratory path to the selected target role. Uses existing profile and vacancy data; no schema migration or provider call. Remaining: a curated and maintained training/certification resource catalog, a passing end-to-end check for the new endpoint, and rollout to the running Docker API/web services. |
| Employer access/workspace foundation (Phase Three prerequisite) | Employer/Admin | P0 | Completed | Admin-issued OWNER/RECRUITER invitations, employer login/acceptance, organization/member administration, membership-scoped workspace reads, organization suspension, member suspension/restoration and last-active-owner protection are implemented. Migration `20261208110000_employer_workspace_foundation` is applied; Prisma reports all 22 migrations up to date. Invitation unit tests (3/3) and employer onboarding/access integration (1/1) pass. Full backend typechecking remains blocked by two diagnostics in the unrelated `tests/interviewCoach.test.ts`; focused employer lint and frontend checks pass. |
| E1–E9 — Employer premium features | Employer | P1 | In Progress (E1.1 implemented; E1.2 verification pending; E1.3 implemented, verification pending) | E1.1 adds organization-owned submissions pending admin review and an employer posting/review-status UI. E1.2 adds tenant-scoped direct-application list/detail/status endpoints and an employer applicant-pipeline UI. E1.3 adds employer interview scheduling, editing/rescheduling and cancellation, using the existing Interview model and notification outbox. The focused employer database test is blocked during fixture setup by Prisma connectivity (P1001); frontend checks, changed-file backend lint and backend source-only typechecking pass, while full backend typechecking still reports two pre-existing diagnostics in `tests/interviewCoach.test.ts`. E2–E9 remain unimplemented; existing listings remain unassigned unless explicitly linked. |

**Candidate-feature summary:** C3–C7 are complete and C8 remains partially implemented; see the feature rows and progress notes below.

**Current active task:** E1.3 — employer interview scheduling and management; complete database-backed verification before starting another ATS subfeature. Keep E1.2 verification pending until its focused database-backed test passes.

---

### C6 progress — Featured Candidate & Profile Visibility

**Status: Completed; promotional credits remain planned.** Added an explicit private-by-default recruiter-discovery control, an opt-in directory searchable by title/category/skill/location, profile pages limited to professional fields, Premium featured labels and featured-first ordering across every directory page. Owner analytics display daily aggregate directory impressions and full-profile views over 30 days. Public profile responses redact email/phone patterns from free text and omit account identity/contact details, CVs and application history. Migration `20261203120000_candidate_visibility` adds opt-in discovery and anonymous daily counters; additive migration `20261207110000_candidate_visibility_impressions` adds impression counts.

**Verification:** `20261207110000_candidate_visibility_impressions` applied successfully; Prisma reports all 20 migrations up to date. Prisma client generation, backend/frontend TypeScript checks and production builds passed. The C5 interview coach tests passed 3/3; the C6 privacy/analytics integration test passed (1 passed, 11 skipped by name filter). API `/health/live`, `/health/ready`, and `/api/v1/candidates` return 200. Frontend `/`, `/candidates`, and `/career/visibility` return 200. Docker Compose reports API, web, worker, PostgreSQL and Redis running; API/web, PostgreSQL and Redis health checks are healthy. `npm ci` reported 8 advisories (7 moderate, 1 critical); no dependency changes were made as part of C6. Optional promotional credits remain planned because product rules are undefined. Next: C7 — Professional Digital Portfolio.

### C7 progress — Professional Digital Portfolio

**Status: Implemented; Docker rollout pending.** Added private-by-default `portfolioSlug`/`portfolioVisible` settings, public `/portfolio/:slug` API and `/portfolio/[slug]` page, and candidate controls for URL selection, publication and link copying. The page presents biography, skills, work samples/projects, experience, education, credentials, achievements and languages from existing profile data. It remains independently private when recruiter discovery is enabled or disabled. The API redacts email/phone patterns from public text, allows only HTTP(S) external links, and excludes account contact, CVs, application records and AI data. Migration `20261207160000_candidate_public_portfolio` is additive and applied.

**Verification:** Prisma client generation and migration deployment passed; 21 migrations are present and the database schema is current. Backend/frontend TypeScript checks passed. Focused portfolio privacy/publication integration test passed (1 passed, 12 skipped by name filter). Backend changed-file ESLint passed; the focused frontend ESLint command produced no output and was stopped. The webpack production build passed and includes `/portfolio/[slug]`. Refreshed Docker API and web containers are healthy; API `/health/live`, `/health/ready` return 200, the portfolio API recognizes an unknown slug and returns the expected `PORTFOLIO_NOT_FOUND`, and frontend `/portfolio/portfolio-check-not-found`, `/career`, and `/candidates` return 200. PostgreSQL, Redis and worker remained running during API/web replacement. No existing profile data was removed or renamed. Next: C8 — Skill Gap & Career Roadmap.

### C8 progress — Skill Gap & Career Roadmap

**Status: Partially implemented.** Added an owner-scoped candidate endpoint and `/career/roadmap` page linked from the career workspace. Candidates can choose from active approved vacancies, inspect the existing deterministic profile-to-vacancy match text gaps, and receive general learning guidance, a certification decision checklist, milestones and an exploratory progression path. The page and API clearly explain that missing vacancy wording is not proof of a missing skill, qualification, or hiring outcome. Training and credential guidance is general and vendor-neutral; there is no maintained catalog of specific courses or certifications. Uses existing data and adds no migration.

**Verification:** The roadmap service unit test passed. Backend and frontend TypeScript checks, backend production compilation/Prisma client generation, and the Next.js webpack production build passed; the build includes `/career/roadmap`. The focused profile integration run passed (2 passed, 11 skipped by name filter), including the profile setup and the roadmap endpoint response assertions. The earlier failure was caused by filtering out the profile setup test that assigns the fixture's seven years of experience. The Docker API/web image build did not complete: the initial default Turbopack build stalled, and a retry switched the frontend Dockerfile to the locally verified webpack command but was stopped after prolonged BuildKit delays. No services were replaced; API readiness returned 200 and the existing `/career` route returned 200 after stopping the build. The running app remains on C7. Next: complete the Docker image build, verify `/career/roadmap` in the running stack, then continue with the next planned feature. Specific maintained training/certification recommendations remain a product-data gap.

### Phase Three progress — Employer access and workspace foundation

**Status: Completed (workspace/security foundation).** Added an additive employer foundation: `EMPLOYER` accounts; organizations; OWNER/RECRUITER memberships; hashed, seven-day invitations; admin-only organization, invitation and member controls; employer login and invite acceptance; and membership-scoped organization reads. Invitations are one-time, revocable, and carry the bearer token only in the URL fragment; no email delivery is connected and no real messages were sent. Existing jobs remain unassigned because `Job.employerOrganizationId` is nullable and no backfill was added. Public job response projections remain unchanged. Admin member status changes use a serializable transaction and reject suspension, revocation or demotion of the last active OWNER.

**Verification:** Migration `20261208110000_employer_workspace_foundation` was the sole pending migration after read-only preflight and was applied under the user's conditional authorization. Prisma then reported all 22 migrations up to date; PostgreSQL (`localhost:5433`) and Redis (`localhost:6379`) were reachable. Prisma validation/client generation passed. Focused backend ESLint passed; `employerInvitations.test.ts` passed 3/3; the DB-backed `employerAccess.test.ts` passed 1/1, covering admin invitation/onboarding, one-time acceptance, workspace session access, cross-organization denial, admin-route denial, last-active-owner protection, and organization suspension. Its test setup now creates a random temporary admin fixture and cleans only its uniquely identified test users, organizations and audit rows. Frontend typechecking and focused employer-page ESLint passed. Full backend typechecking still reports two `TS2532` errors in the unrelated `tests/interviewCoach.test.ts` at lines 30 and 52; no employer-code diagnostics were reported. No reset or deletion of existing application data was performed.

**Remaining risks and next steps:** Endpoint-level login/invitation rate limits use the default in-process store; use shared storage before relying on them across multiple API replicas. E1.1's database-backed integration test still needs a rerun; the user has since confirmed PostgreSQL and Redis are running and reachable. E2–E9 remain unimplemented.

### E1.1 progress — Employer-owned job submission

**Status: Implemented; database-backed verification pending.** Added active-membership-scoped endpoints to list and submit vacancies for an employer organization. Submitted vacancies use the existing internal manual source, link to the submitting organization, and enter the existing admin moderation queue as `ACTIVE`/`PENDING`. Added employer workspace controls for direct or external applications, vacancy details, and review-status visibility. Public job search and detail continue to require admin approval. No schema migration was added; existing listings remain unassigned.

**Verification:** Focused backend ESLint passed for the earlier employer API and integration-test revision; frontend ESLint and frontend TypeScript checking passed for the earlier workspace revision. Backend typechecking reported only the two existing `TS2532` errors in `tests/interviewCoach.test.ts`. The expanded employer integration test was previously blocked at database setup because PostgreSQL and Redis were unreachable. The user has since confirmed both containers are running and ports 5433/6379 are reachable, but the integration test and current lint/typecheck checks have not yet been rerun because the agent terminal runner failed before command execution. The test covers authorization, invalid input, pending queue visibility, public invisibility, and approval-to-public visibility, and avoids Telegram publication when enabled. No migration, reset, email, or external publication was performed for E1.1.

### E1.2 progress — Tenant-scoped employer applicant pipeline

**Status: Implemented; verification pending.** Added active-membership-scoped endpoints to list and view non-draft DIRECT applications for organization-owned jobs and to update application status using the existing transition rules. Responses omit candidate email from the list and expose it only on authorized detail; candidate-managed EXTERNAL tracking records are excluded. Status updates write status history, an audit record and the existing application-notification outbox entry. The employer workspace links to a new pipeline page with applicant search, vacancy/status filters, pagination, document-snapshot review, status history and permitted status updates. No database schema or migration change was required.

**Verification:** Extended `employerAccess.test.ts` with cross-tenant isolation, external-record privacy, detail/document access, invalid status transition, status-history and email-disabled outbox assertions. Frontend TypeScript checking and focused ESLint passed; changed-file backend ESLint and source-only backend TypeScript checking passed. Full backend TypeScript checking still reports only two existing `TS2532` diagnostics in `tests/interviewCoach.test.ts` (lines 30 and 52). The focused database-backed test was rerun but failed in `beforeAll` at the first `prisma.user.create()` with P1001, before any assertions; no real email was sent. PostgreSQL/Redis ports were previously confirmed reachable by the user, but the agent test process still cannot establish Prisma connectivity. Treat E1.2 as implemented but not verified until the focused test passes.

### E1.3 progress — Employer interview scheduling and management

**Status: Implemented; database-backed verification pending.** Reused the existing `Interview` model and admin interview workflow by extracting shared validation and transactional create/update behavior. Added organization-scoped employer interview endpoints that require an active membership and active organization, and restrict access to non-draft DIRECT applications for jobs owned by that organization. Employer interview responses omit private feedback/outcome fields. Scheduling updates application status/history and writes candidate notification outbox rows; updates, reschedules and cancellations also record candidate-facing notification events with cancellation-specific text. The employer pipeline now lists interviews, schedules new ones, edits/reschedules and cancels, using the existing timezone-safe conversion helper. No schema change or migration was needed.

**Verification:** Added focused employer integration assertions for cross-tenant denial, external-application denial, safe response projections, schedule/reschedule/cancel, status history, recipient and outbox state while email is disabled. The test remains blocked before assertions by Prisma P1001 during fixture setup. Frontend TypeScript and focused ESLint pass; changed-file backend ESLint and source-only backend typechecking pass. Full backend typechecking has the two pre-existing `tests/interviewCoach.test.ts` diagnostics noted above. Admin API retains its shared scheduling/update path and its existing feedback/outcome access; regression execution remains pending because the database-backed suite did not start. No migration, reset, real email or data cleanup outside uniquely scoped test fixtures was performed.

## 10. Feature-by-Feature Implementation Rules

For each feature:

1. Review the feature specification.
2. Review the existing codebase relevant to that feature.
3. Identify existing components and services to reuse.
4. Identify missing database structures.
5. Create migrations where necessary.
6. Identify required API endpoints.
7. Implement backend functionality.
8. Implement frontend functionality.
9. Integrate subscription entitlements.
10. Integrate AI services where required.
11. Implement validation and security.
12. Add error and loading states.
13. Test the feature.
14. Test relevant existing workflows.
15. Update documentation.
16. Update the task tracker.
17. Report completed work.
18. Identify the next feature.

### Strict incremental implementation rule

Implement **one feature or one logically bounded subfeature at a time**.

Do not begin the next major feature until:

- The current feature has been implemented.
- The current feature has been tested.
- Existing related workflows have been regression-tested.
- Documentation has been updated.
- The progress tracker has been updated.

If a feature is too large, divide it into smaller deliverables and implement them sequentially.

Do not create a massive implementation that modifies unrelated parts of the project simultaneously.

---

## 11. UI/UX Requirements

Premium features must feel native to Waliin Jobs.

Requirements:

- Preserve the existing design system.
- Maintain consistency across candidate and employer dashboards.
- Use responsive design.
- Support desktop, tablet and mobile.
- Provide accessible interfaces.
- Provide clear Premium indicators.
- Provide subscription upgrade flows where needed.
- Provide feature usage indicators where applicable.
- Provide clear AI processing states.
- Provide empty states.
- Provide error states.
- Provide confirmation states.
- Provide clear assessment instructions.
- Provide candidate-friendly multilingual voice interfaces.
- Avoid cluttered dashboards.
- Use reusable components.

Premium features should be discoverable without disrupting free users' existing workflows.

---

## 12. Final Deliverables

### After Phase One

Provide:

1. Codebase audit summary.
2. Existing feature inventory.
3. Existing architecture overview.
4. Updated Premium feature plan.
5. Updated development roadmap.
6. Feature tracker.
7. Dependency analysis.
8. Recommended first implementation task.
9. Identified risks.
10. Documentation changes.

### After every implementation task

Provide:

1. Feature implemented.
2. Files modified.
3. Database changes.
4. API changes.
5. UI changes.
6. AI integrations used.
7. Entitlement changes.
8. Tests performed.
9. Test results.
10. Known limitations.
11. Documentation updated.
12. Next recommended task.

### Completion requirements

A feature is not considered completed merely because:

- A page exists.
- A button exists.
- A static dashboard is displayed.
- Mock data is shown.
- An AI prompt was created.
- An API endpoint was created without frontend integration.
- Frontend functionality exists without backend authorization.

Completion requires the actual end-to-end functionality appropriate to that feature, testing and documentation.

---

### E1.2/E1.3 verification refresh — 2026-12-10

E1.2 pipeline and E1.3 scheduling/rescheduling implementation remain present. E1.3 needs no migration: the existing `Interview`, `ApplicationStatusHistory`, and `ApplicationNotificationOutbox` models cover interview details, application history, and candidate notification events. No migration was created or applied. Current database migration status could not be revalidated: PostgreSQL, Redis, API, and web ports 5433/6379/4000/3000 were unreachable, and Prisma returned P1001.

Added `frontend/e2e/employer-application-pipeline.spec.ts` with three API-stubbed browser flows covering direct-application review/status progression, interview scheduling, timezone conversion, rescheduling, and rendered status/time. Frontend typecheck and focused ESLint passed; Playwright discovered all three tests, but execution did not reach assertions: the production build failed with EPERM creating `.next/types/app/admin/(panel)/applications`, then a Next.js dev-server attempt timed out during plugin setup. The focused employer integration suite also failed in `beforeAll` at `prisma.user.create()` before assertions. E1.2/E1.3 database-backed verification remains pending; these UI tests are not reported as passing. External Resend traffic was blocked in the test, and no real email or migration was applied.

## 13. Start Now

Begin with **Phase One: Codebase Audit and Premium Feature Plan**.

Do not immediately start implementing all Premium features.

First inspect the existing Waliin Jobs project, identify its existing features and development plan, update the roadmap, establish priorities and prepare a feature tracker.

Once Phase One is complete, begin implementing the first approved feature incrementally, following the implementation rules above.

Maintain the existing Waliin Jobs codebase, architecture and functionality throughout the process.

The ultimate goal is to build a scalable, secure, AI-powered, Premium career and recruitment ecosystem for Waliin Jobs.
