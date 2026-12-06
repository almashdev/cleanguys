import { describe, expect, it } from 'vitest';
import { anchorUse, lintPost, parseSeed, planLinks } from '@almash/kit/blog';
import { NOTES } from './config';
import { NOTE_SEEDS } from './seeds';

// REQ-085: every starting post passes the kit's lint (voice, facts, links) exactly as a pipeline post must.
const posts = Object.entries(NOTE_SEEDS).map(([slug, text]) => parseSeed(slug, text));
describe('quiet blog seeds', () => {
  it('have their own slugs, known topics and voices', () => {
    expect(posts.length).toBeGreaterThanOrEqual(4);
    expect(new Set(posts.map((p) => p.slug)).size).toBe(posts.length);
    for (const p of posts) { expect(NOTES.topics.some((t) => t.id === p.topicId)).toBe(true); expect(NOTES.personas.some((x) => x.id === p.personaId)).toBe(true); }
  });
  for (const p of posts) {
    it(`${p.slug} passes the lint`, () => {
      const topic = NOTES.topics.find((t) => t.id === p.topicId)!;
      const plan = planLinks(topic, NOTES, []);
      const others = posts.filter((x) => x.slug !== p.slug);
      expect(lintPost({ title: p.title, description: p.description, bodyMd: p.bodyMd }, { cfg: NOTES, topic, others, anchorUse: anchorUse(others, NOTES), linkBudget: plan.budget, allowedTargets: plan.targets.map((t) => t.key) })).toEqual([]);
    });
  }
  it('never name PiggyBank or the cleaner side', () => { for (const p of posts) expect(p.bodyMd).not.toMatch(/piggy\s?bank|subcontractor|free leads/i); });
});
