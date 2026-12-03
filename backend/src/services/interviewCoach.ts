import { z } from 'zod';
import { askCareerAssistant, type AIResult } from '../lib/ai.js';

export const interviewQuestionSetSchema = z.object({
  questions: z.array(z.object({
    question: z.string().min(10).max(800),
    type: z.enum(['technical', 'behavioral', 'situational']),
    focus: z.string().min(2).max(300),
    answerStructure: z.array(z.string().min(2).max(200)).min(2).max(6),
    evaluationCriteria: z.array(z.string().min(2).max(200)).min(2).max(6),
    sampleAnswerOutline: z.array(z.string().min(2).max(250)).min(2).max(6),
  })).min(1).max(8),
});

export const interviewAnswerFeedbackSchema = z.object({
  score: z.number().int().min(1).max(5),
  summary: z.string().min(3).max(500),
  strengths: z.array(z.string().min(2).max(250)).max(5),
  improvements: z.array(z.string().min(2).max(250)).max(5),
  suggestedStructure: z.array(z.string().min(2).max(250)).min(2).max(6),
  followUpQuestion: z.string().min(5).max(500),
});

export type InterviewQuestionSet = z.infer<typeof interviewQuestionSetSchema>;
export type InterviewAnswerFeedback = z.infer<typeof interviewAnswerFeedbackSchema>;

const safeParse = <T>(schema: z.ZodType<T>, result: AIResult): { ok: true; data: T } | { ok: false; result: AIResult } => {
  if (!result.ok || !result.data) return { ok: false, result };
  const parsed = schema.safeParse(result.data);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, result: { ...result, ok: false, data: undefined, message: 'AI returned an incomplete interview-coaching response. Please try again.' } };
};

export async function generateInterviewQuestions(input: {
  jobTitle: string;
  jobDescription?: string | null;
  category?: string | null;
  experienceLevel: string;
  questionTypes: Array<'technical' | 'behavioral' | 'situational'>;
  count: number;
  profile: { headline: string | null; currentTitle: string | null; yearsExperience: number | null; skills: string[]; experienceTitles: string[] };
}) {
  const result = await askCareerAssistant({
    operation: 'generateInterviewQuestions',
    jsonMode: true,
    prompt: `Create ${input.count} distinct interview practice questions as JSON: {"questions":[{"question":"...","type":"technical|behavioral|situational","focus":"...","answerStructure":["..."],"evaluationCriteria":["..."],"sampleAnswerOutline":["..."]}]}. Use only requested types: ${input.questionTypes.join(', ')}. Tailor to job title: ${input.jobTitle}; category: ${input.category ?? 'not specified'}; level: ${input.experienceLevel}. Vacancy description: ${input.jobDescription?.slice(0, 2500) || 'not supplied'}. Candidate context: ${JSON.stringify(input.profile)}. Keep the questions realistic and inclusive. Answer structures should be coaching guidance. For behavioral questions use STAR (situation, task, action, result) where useful. Sample outlines must not invent candidate facts; use placeholders or explain which real example to choose. Return exactly ${input.count} questions.`,
  });
  const parsed = safeParse(interviewQuestionSetSchema, result);
  if (!parsed.ok) return parsed;
  if (parsed.data.questions.length < input.count) {
    return { ok: false as const, result: { ...result, ok: false, message: 'AI returned fewer questions than requested. Please try again.' } };
  }
  return { ok: true as const, result, data: { questions: parsed.data.questions.slice(0, input.count) } };
}

export async function evaluateInterviewAnswer(input: {
  question: string;
  type: 'technical' | 'behavioral' | 'situational';
  answer: string;
  jobTitle: string;
  experienceLevel: string;
  evaluationCriteria?: string[];
}) {
  const result = await askCareerAssistant({
    operation: 'evaluateInterviewPracticeAnswer',
    jsonMode: true,
    prompt: `Evaluate a candidate's practice answer using this JSON schema: {"score":1,"summary":"...","strengths":["..."],"improvements":["..."],"suggestedStructure":["..."],"followUpQuestion":"..."}. Score from 1 (needs substantial work) to 5 (clear and convincing), based on relevance, specificity, structure and clarity; do not judge protected traits, accent, or writing polish beyond understandability. Give constructive, actionable feedback and do not present the score as an employment prediction. Job: ${input.jobTitle}; experience level: ${input.experienceLevel}; question type: ${input.type}; question: ${input.question}; criteria: ${JSON.stringify(input.evaluationCriteria ?? [])}; candidate's practice answer: ${input.answer.slice(0, 4000)}. Never add qualifications or experiences not present in their answer.`,
  });
  const parsed = safeParse(interviewAnswerFeedbackSchema, result);
  return parsed.ok ? { ok: true as const, result, data: parsed.data } : parsed;
}
