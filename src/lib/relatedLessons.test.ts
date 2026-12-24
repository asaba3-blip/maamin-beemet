import { describe, expect, it } from 'vitest';
import { selectRelatedLessons } from './relatedLessons.mjs';

const current = { id: 'current', title: 'הליכה בדרך האמת', topic_id: 'faith', related_lessons: ['manual'] };
const lesson = (id: string, extra = {}) => ({ id, title: 'נושא אחר', summary: '', published: true, created_at: '2026-12-01', ...extra });

describe('related lessons', () => {
  it('shows no more than four published, unique lessons and excludes the current lesson', () => {
    const result = selectRelatedLessons(current, [lesson('current'), lesson('draft', { published: false }), lesson('a'), lesson('a'), lesson('b'), lesson('c'), lesson('d'), lesson('e')]);
    expect(result.map(item => item.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('prioritizes manually related lessons, then the same topic, then shared title words', () => {
    const result = selectRelatedLessons(current, [lesson('newest', { created_at: '2026-12-24' }), lesson('title', { title: 'דרך האמת' }), lesson('topic', { topic_id: 'faith' }), lesson('manual')]);
    expect(result.map(item => item.id)).toEqual(['manual', 'topic', 'title', 'newest']);
  });
  it('returns the available lessons when fewer than three exist', () => {
    expect(selectRelatedLessons(current, [lesson('only')]).map(item => item.id)).toEqual(['only']);
    expect(selectRelatedLessons(current, [])).toEqual([]);
  });
});