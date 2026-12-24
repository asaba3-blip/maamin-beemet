import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const uuid = z.string().uuid();
const requestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_comment"),
    lessonId: uuid,
    guestName: z.string().trim().max(60).optional(),
    content: z.string().trim().min(1).max(1000),
  }),
  z.object({
    action: z.literal("get_like"),
    lessonId: uuid,
    guestId: uuid,
  }),
  z.object({
    action: z.literal("set_like"),
    lessonId: uuid,
    guestId: uuid,
    shouldLike: z.boolean(),
  }),
]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const parsed = requestSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return json({ error: "invalid input", issues: parsed.error.flatten() }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const input = parsed.data;

    if (input.action === "create_comment") {
      const { data, error } = await supabase.rpc("create_guest_comment", {
        p_lesson_id: input.lessonId,
        p_guest_name: input.guestName?.trim() || null,
        p_content: input.content,
      });
      if (error) {
        console.error("create_guest_comment", error);
        return json({ error: "failed" }, 500);
      }
      return json({ commentId: data });
    }

    if (input.action === "get_like") {
      const { data, error } = await supabase.rpc("get_guest_lesson_like", {
        p_lesson_id: input.lessonId,
        p_guest_id: input.guestId,
      });
      if (error) {
        console.error("get_guest_lesson_like", error);
        return json({ error: "failed" }, 500);
      }
      return json({ isLiked: data === true });
    }

    const { data, error } = await supabase.rpc("set_guest_lesson_like", {
      p_lesson_id: input.lessonId,
      p_guest_id: input.guestId,
      p_should_like: input.shouldLike,
    });
    if (error) {
      console.error("set_guest_lesson_like", error);
      return json({ error: "failed" }, 500);
    }
    const result = Array.isArray(data) ? data[0] : data;
    return json({
      isLiked: result?.is_liked === true,
      likesCount: typeof result?.likes_count === "number" ? result.likes_count : null,
    });
  } catch (error) {
    console.error("guest-engagement", error);
    return json({ error: "Internal server error" }, 500);
  }
});
