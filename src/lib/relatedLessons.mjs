// Shared by the interactive page and the build-time crawler HTML.
const STOP_WORDS = new Set(['שיעור', 'שיעורים', 'האם', 'של', 'על', 'את', 'עם', 'מה', 'למה', 'איך', 'ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי']);

function words(text = '') {
  return new Set(String(text).normalize('NFKC').toLowerCase()
    .replace(/[\u0591-\u05C7]/g, '')
    .match(/[\p{L}\p{N}]+/gu)?.filter(word => word.length > 1 && !STOP_WORDS.has(word)) || []);
}

export function selectRelatedLessons(current, candidates, limit = 4) {
  const manualIds = current.related_lessons || [];
  const titleWords = words(current.title);
  const summaryWords = words(current.summary);
  const seen = new Set([current.id]);
  return candidates.filter(item => {
    if (item.published !== true || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  }).map(item => {
    const manualIndex = manualIds.indexOf(item.id);
    const sharedTitle = [...words(item.title)].filter(word => titleWords.has(word)).length;
    const sharedSummary = [...words(item.summary)].filter(word => summaryWords.has(word)).length;
    return {
      item,
      manualIndex,
      score: (current.topic_id && item.topic_id === current.topic_id ? 20 : 0) + sharedTitle * 5 + sharedSummary,
    };
  }).sort((a, b) => {
    if (a.manualIndex >= 0 || b.manualIndex >= 0) {
      if (a.manualIndex < 0) return 1;
      if (b.manualIndex < 0) return -1;
      return a.manualIndex - b.manualIndex;
    }
    return b.score - a.score || String(b.item.created_at || '').localeCompare(String(a.item.created_at || '')) || a.item.id.localeCompare(b.item.id);
  }).slice(0, limit).map(({ item }) => item);
}