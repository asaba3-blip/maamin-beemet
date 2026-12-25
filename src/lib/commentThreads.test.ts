import { describe, expect, it } from 'vitest';
import { commentThreads, removedCommentCount } from './commentThreads';
import { commentSchema } from './validation';
describe('admin comment replies', () => {
  const rows = [{id:'a'}, {id:'b'}, {id:'r',parent_id:'a'}, {id:'r2',parent_id:'a'}];
  it('groups multiple replies only under their parent', () => {
    expect(commentThreads(rows).map(t => [t.comment.id, t.replies.length])).toEqual([['a',2],['b',0]]);
  });
  it('counts unanswered root comments, not replies', () => {
    expect(commentThreads(rows).filter(t => !t.replies.length).map(t => t.comment.id)).toEqual(['b']);
  });
  it('removes the parent and its replies together', () => {
    expect(removedCommentCount(rows,'a')).toBe(3);
    expect(removedCommentCount(rows,'r')).toBe(1);
  });
  it('accepts up to 1000 characters but not empty or longer replies', () => {
    const lesson_id='b5daf2d3-8a72-4f38-a77a-9b5a5e1a4a01';
    expect(commentSchema.safeParse({lesson_id,content:'א'.repeat(1000)}).success).toBe(true);
    expect(commentSchema.safeParse({lesson_id,content:'א'.repeat(1001)}).success).toBe(false);
    expect(commentSchema.safeParse({lesson_id,content:'  '}).success).toBe(false);
  });
});
