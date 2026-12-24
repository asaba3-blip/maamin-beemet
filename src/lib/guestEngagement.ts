import { supabase } from "@/integrations/supabase/client";

const GUEST_ID_KEY = "lesson_guest_id";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let memoryGuestId: string | null = null;

export function getGuestId(): string {
  try {
    const stored = window.localStorage.getItem(GUEST_ID_KEY);
    if (stored && UUID_PATTERN.test(stored)) return stored;
    const id = crypto.randomUUID();
    window.localStorage.setItem(GUEST_ID_KEY, id);
    return id;
  } catch {
    if (!memoryGuestId) memoryGuestId = crypto.randomUUID();
    return memoryGuestId;
  }
}

export async function getGuestLike(lessonId: string): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke("guest-engagement", {
    body: { action: "get_like", lessonId, guestId: getGuestId() },
  });
  if (error) throw error;
  return data?.isLiked === true;
}

export async function setGuestLike(lessonId: string, shouldLike: boolean) {
  const { data, error } = await supabase.functions.invoke("guest-engagement", {
    body: { action: "set_like", lessonId, guestId: getGuestId(), shouldLike },
  });
  if (error) throw error;
  return {
    isLiked: data?.isLiked === true,
    likesCount: typeof data?.likesCount === "number" ? data.likesCount : null,
  };
}

export async function createGuestComment(lessonId: string, guestName: string, content: string) {
  const { data, error } = await supabase.functions.invoke("guest-engagement", {
    body: { action: "create_comment", lessonId, guestName: guestName.trim(), content },
  });
  if (error) throw error;
  return data?.commentId as string;
}
