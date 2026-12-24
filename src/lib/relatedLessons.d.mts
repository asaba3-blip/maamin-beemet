export interface RelatedLessonCandidate {
  id: string;
  title: string;
  summary?: string | null;
  topic_id?: string | null;
  related_lessons?: string[] | null;
  created_at?: string | null;
  published?: boolean;
}
export function selectRelatedLessons<T extends RelatedLessonCandidate>(current: RelatedLessonCandidate, candidates: T[], limit?: number): T[];