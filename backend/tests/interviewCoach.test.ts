import { beforeEach, describe, expect, it, vi } from 'vitest';

const { askCareerAssistant } = vi.hoisted(() => ({ askCareerAssistant: vi.fn() }));
vi.mock('../src/lib/ai.js', () => ({ askCareerAssistant }));

import { evaluateInterviewAnswer, generateInterviewQuestions } from '../src/services/interviewCoach.js';

const question = {
  question: 'Tell me about a difficult production issue you resolved.',
  type: 'behavioral' as const,
  focus: 'Problem solving',
  answerStructure: ['Describe the situation', 'Explain your action', 'Share the result'],
  evaluationCriteria: ['Specific example', 'Clear personal contribution'],
  sampleAnswerOutline: ['Use a real incident', 'Explain your own steps'],
};

beforeEach(() => askCareerAssistant.mockReset());

describe('AI interview coaching', () => {
  it('generates a validated question set with answer structures and grounded outlines', async () => {
    askCareerAssistant.mockResolvedValue({ ok: true, provider: 'groq', output: '{}', data: { questions: [question, { ...question, question: 'How do you investigate a slow API?' }, { ...question, question: 'Describe how you communicate during an outage.' }] }, message: 'ok' });
    const result = await generateInterviewQuestions({
      jobTitle: 'Platform Engineer', jobDescription: 'Maintain TypeScript services.', category: 'Technology',
      experienceLevel: 'intermediate', questionTypes: ['behavioral'], count: 3,
      profile: { headline: null, currentTitle: null, yearsExperience: 2, skills: ['TypeScript'], experienceTitles: ['Developer'] },
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.questions[0]).toMatchObject({ type: 'behavioral', answerStructure: expect.any(Array), sampleAnswerOutline: expect.any(Array) });
    expect(askCareerAssistant).toHaveBeenCalledWith(expect.objectContaining({ operation: 'generateInterviewQuestions', jsonMode: true }));
    expect(askCareerAssistant.mock.calls[0]?.[0]?.prompt).toContain('Platform Engineer');
  });

  it('rejects malformed AI question output instead of returning incomplete questions', async () => {
    askCareerAssistant.mockResolvedValue({ ok: true, provider: 'groq', output: '{}', data: { questions: [{ question: 'Too short' }] }, message: 'ok' });
    const result = await generateInterviewQuestions({
      jobTitle: 'Analyst', experienceLevel: 'entry', questionTypes: ['situational'], count: 3,
      profile: { headline: null, currentTitle: null, yearsExperience: null, skills: [], experienceTitles: [] },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.result.message).toMatch(/incomplete/);
  });

  it('evaluates practice answers with the coaching rubric and not an employment decision', async () => {
    const feedback = { score: 4, summary: 'Clear and relevant.', strengths: ['Explained the action'], improvements: ['Add a measurable result'], suggestedStructure: ['Situation', 'Action', 'Result'], followUpQuestion: 'What changed after your fix?' };
    askCareerAssistant.mockResolvedValue({ ok: true, provider: 'groq', output: '{}', data: feedback, message: 'ok' });
    const result = await evaluateInterviewAnswer({
      question: question.question, type: 'behavioral', answer: 'I investigated a service issue and fixed the underlying bug with a teammate.',
      jobTitle: 'Platform Engineer', experienceLevel: 'intermediate', evaluationCriteria: question.evaluationCriteria,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual(feedback);
    expect(askCareerAssistant.mock.calls[0]?.[0]?.prompt).toContain('not present the score as an employment prediction');
  });
});
