export interface ThreadComment {
  id: string;
  parent_id?: string | null;
}

export function commentThreads<T extends ThreadComment>(comments: T[]) {
  return comments.filter(c => !c.parent_id).map(comment => ({
    comment,
    replies: comments.filter(reply => reply.parent_id === comment.id),
  }));
}

export function removedCommentCount(comments: ThreadComment[], id: string) {
  return comments.filter(c => c.id === id || c.parent_id === id).length;
}
