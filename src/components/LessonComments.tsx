import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Trash2, MessageCircle, Sparkles } from "lucide-react";
import { guestCommentSchema } from "@/lib/validation";
import { commentThreads, removedCommentCount } from "@/lib/commentThreads";
import { createGuestComment } from "@/lib/guestEngagement";

interface CommentRow {
  id: string;
  content: string;
  created_at: string;
  user_id: string | null;
  guest_name: string | null;
  parent_id?: string | null;
  is_admin_reply?: boolean;
  author_name: string;
  author_avatar: string | null;
}

interface Props {
  lessonId: string;
  discussionPrompt?: string | null;
  onCountChange?: (delta: number) => void;
}

const MAX_LEN = 1000;

export function LessonComments({ lessonId, discussionPrompt, onCountChange }: Props) {
  const { user, isAdmin } = useAuth();
  const { toast } = useToast();
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [content, setContent] = useState("");
  const [guestName, setGuestName] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (lessonId) fetchComments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId]);

  useEffect(() => {
    if (loading) return;
    const hash = window.location.hash;
    if (hash.startsWith("#comment-")) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("ring-2", "ring-primary");
        setTimeout(() => el.classList.remove("ring-2", "ring-primary"), 2500);
      }
    }
  }, [loading, comments]);

  const fetchComments = async () => {
    setLoading(true);
    const { data: cData, error } = await supabase
      .from("comments")
      .select("id, content, created_at, user_id, guest_name, parent_id, is_admin_reply")
      .eq("lesson_id", lessonId)
      .order("created_at", { ascending: false });

    if (error || !cData) {
      setComments([]);
      setLoading(false);
      return;
    }

    const userIds = Array.from(
      new Set(cData.map((c) => c.user_id).filter((id): id is string => Boolean(id)))
    );
    const profileMap = new Map<string, { name: string; avatar: string | null }>();

    if (userIds.length > 0) {
      const { data: profiles } = await (supabase.rpc as any)("get_comment_author_profiles", {
        p_user_ids: userIds,
      });

      (profiles as any[] | null)?.forEach((p: any) => {
        profileMap.set(p.user_id, {
          name: p.display_name || "משתמש",
          avatar: p.avatar_url,
        });
      });
    }

    setComments(
      cData.map((c) => {
        const profile = c.user_id ? profileMap.get(c.user_id) : undefined;
        return {
          ...c,
          author_name: c.user_id
            ? profile?.name || "משתמש"
            : c.guest_name?.trim() || "אורח",
          author_avatar: c.user_id ? profile?.avatar || null : null,
        };
      })
    );
    setLoading(false);
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      const parsed = guestCommentSchema.safeParse({
        content,
        lesson_id: lessonId,
        guest_name: guestName,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.errors[0]?.message || "תגובה לא תקינה");
      }

      if (user) {
        const { error } = await supabase.from("comments").insert({
          lesson_id: lessonId,
          user_id: user.id,
          content: parsed.data.content,
        });
        if (error) throw error;
      } else {
        await createGuestComment(lessonId, parsed.data.guest_name || "", parsed.data.content);
      }
    },
    onSuccess: () => {
      setContent("");
      setGuestName("");
      onCountChange?.(1);
      void fetchComments();
    },
    onError: (error) => {
      toast({
        title: "שגיאה",
        description: error instanceof Error ? error.message : "לא ניתן לשלוח את התגובה",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (commentId: string) => {
      const { error } = await supabase.from("comments").delete().eq("id", commentId);
      if (error) throw error;
      return commentId;
    },
    onSuccess: (commentId) => {
      onCountChange?.(-removedCommentCount(comments, commentId));
      setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_id !== commentId));
    },
    onError: () => {
      toast({
        title: "שגיאה",
        description: "לא ניתן למחוק את התגובה",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = () => {
    if (!submitMutation.isPending) submitMutation.mutate();
  };

  const remaining = MAX_LEN - content.length;
  const tooLong = content.length > MAX_LEN;
  const prompt = discussionPrompt?.trim();

  const renderComment = (c: CommentRow) => (

              <div
                key={c.id}
                id={`comment-${c.id}`}
                className="flex gap-3 p-4 bg-muted/40 rounded-md scroll-mt-24 target:ring-2 target:ring-primary"
              >
                <Avatar className="h-10 w-10 shrink-0">
                  {c.author_avatar && (
                    <AvatarImage src={c.author_avatar} alt={c.author_name} />
                  )}
                  <AvatarFallback>
                    {c.author_name.charAt(0)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 text-right">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      {(isAdmin || (user && c.user_id === user.id)) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label="מחק תגובה"
                          onClick={() => deleteMutation.mutate(c.id)}
                          disabled={deleteMutation.isPending}
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {new Date(c.created_at).toLocaleDateString("he-IL")}
                      </span>
                    </div>
                    <span className="font-semibold text-sm">{c.author_name}{c.is_admin_reply && <span className="mr-2 text-xs text-primary">מנהל האתר</span>}</span>
                  </div>
                  <p className="text-sm text-foreground break-words whitespace-pre-wrap">
                    {c.content}
                  </p>
                </div>
              </div>

  );

  return (
    <Card id="lesson-comments" className="mt-8 scroll-mt-24">
      <CardContent className="p-6 text-right" dir="rtl">
        <div className="flex items-center justify-end gap-2 mb-6">
          <h2 className="text-2xl font-heading font-semibold">תגובות</h2>
          <MessageCircle className="h-6 w-6 text-primary" />
        </div>

        {prompt && (
          <div className="mb-6 p-4 rounded-md border border-primary/20 bg-primary/5">
            <div className="flex items-start justify-end gap-2">
              <div className="flex-1 text-right">
                <p className="text-sm font-semibold text-primary mb-1">שאלה לקוראים</p>
                <p className="text-foreground leading-relaxed whitespace-pre-wrap">{prompt}</p>
              </div>
              <Sparkles className="h-5 w-5 text-primary shrink-0 mt-0.5" />
            </div>
          </div>
        )}

        <div className="mb-6">
          {!user && (
            <div className="mb-3">
              <label htmlFor="guest-name" className="mb-2 block text-sm font-medium">
                שם או כינוי (אופציונלי)
              </label>
              <Input
                id="guest-name"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                maxLength={60}
                placeholder="אורח"
                className="text-right"
                dir="rtl"
              />
            </div>
          )}
          <Textarea
            id="lesson-comment-content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={MAX_LEN}
            aria-label="כתיבת תגובה"
            placeholder="שתפו מחשבה, שאלה או חוויה מהשיעור..."
            className="text-right"
            dir="rtl"
            rows={4}
          />
          <div className="flex items-center justify-between mt-2">
            <span
              className={`text-sm ${
                tooLong ? "text-destructive" : "text-muted-foreground"
              }`}
            >
              {remaining} / {MAX_LEN}
            </span>
            <Button
              onClick={handleSubmit}
              disabled={submitMutation.isPending || content.trim().length === 0 || tooLong}
            >
              {submitMutation.isPending ? "שולח..." : "שלח תגובה"}
            </Button>
          </div>
        </div>

        {loading ? (
          <p className="text-muted-foreground text-center py-4">טוען תגובות...</p>
        ) : comments.length === 0 ? (
          <p className="text-muted-foreground text-center py-4">
            פתחו את הדיון — מה דעתכם?
          </p>
        ) : (
          <div className="space-y-4">
            {commentThreads(comments).map(({ comment, replies }) => (
              <div key={comment.id}>
                {renderComment(comment)}
                {replies.length > 0 && <div className="mr-4 sm:mr-10 mt-2 border-r-2 border-primary/20 pr-3 space-y-2">{replies.slice().reverse().map(renderComment)}</div>}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
