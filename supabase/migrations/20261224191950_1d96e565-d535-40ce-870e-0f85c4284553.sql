ALTER TABLE public.comments ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.comments ADD COLUMN guest_name text;
ALTER TABLE public.comments
  ADD CONSTRAINT comments_guest_name_length CHECK (guest_name IS NULL OR char_length(btrim(guest_name)) BETWEEN 1 AND 60),
  ADD CONSTRAINT comments_author_type CHECK (user_id IS NULL OR guest_name IS NULL),
  ADD CONSTRAINT comments_content_length CHECK (char_length(btrim(content)) BETWEEN 1 AND 1000);

ALTER TABLE public.likes ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.likes ADD COLUMN guest_id uuid;
ALTER TABLE public.likes
  ADD CONSTRAINT likes_actor_check CHECK ((user_id IS NOT NULL AND guest_id IS NULL) OR (user_id IS NULL AND guest_id IS NOT NULL));

CREATE UNIQUE INDEX likes_user_lesson_unique_idx ON public.likes (lesson_id, user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX likes_guest_lesson_unique_idx ON public.likes (lesson_id, guest_id) WHERE guest_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_guest_comment(p_lesson_id uuid, p_guest_name text, p_content text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_comment_id uuid;
  v_name text;
  v_content text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.lessons WHERE id = p_lesson_id AND published = true) THEN
    RAISE EXCEPTION 'Lesson not found';
  END IF;

  v_name := NULLIF(btrim(p_guest_name), '');
  v_content := btrim(p_content);

  IF v_name IS NOT NULL AND char_length(v_name) > 60 THEN
    RAISE EXCEPTION 'Guest name is too long';
  END IF;

  IF v_content IS NULL OR char_length(v_content) = 0 OR char_length(v_content) > 1000 THEN
    RAISE EXCEPTION 'Invalid comment content';
  END IF;

  INSERT INTO public.comments (lesson_id, user_id, content, guest_name)
  VALUES (p_lesson_id, NULL, v_content, v_name)
  RETURNING id INTO v_comment_id;

  RETURN v_comment_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_guest_comment(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_guest_comment(uuid, text, text) TO anon;

CREATE OR REPLACE FUNCTION public.get_guest_lesson_like(p_lesson_id uuid, p_guest_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_guest_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.lessons l WHERE l.id = p_lesson_id AND l.published = true)
    AND EXISTS (
      SELECT 1 FROM public.likes li
      WHERE li.lesson_id = p_lesson_id
        AND li.guest_id = p_guest_id
        AND li.user_id IS NULL
    );
$$;

REVOKE ALL ON FUNCTION public.get_guest_lesson_like(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_guest_lesson_like(uuid, uuid) TO anon;

CREATE OR REPLACE FUNCTION public.set_guest_lesson_like(p_lesson_id uuid, p_guest_id uuid, p_should_like boolean)
RETURNS TABLE(is_liked boolean, likes_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_guest_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.lessons WHERE id = p_lesson_id AND published = true) THEN
    RAISE EXCEPTION 'Lesson not found or guest id missing';
  END IF;

  IF p_should_like THEN
    INSERT INTO public.likes (lesson_id, user_id, guest_id)
    VALUES (p_lesson_id, NULL, p_guest_id)
    ON CONFLICT (lesson_id, guest_id) WHERE guest_id IS NOT NULL DO NOTHING;
  ELSE
    DELETE FROM public.likes
    WHERE lesson_id = p_lesson_id
      AND guest_id = p_guest_id
      AND user_id IS NULL;
  END IF;

  RETURN QUERY
  SELECT EXISTS (
      SELECT 1 FROM public.likes li
      WHERE li.lesson_id = p_lesson_id
        AND li.guest_id = p_guest_id
        AND li.user_id IS NULL
    ) AS is_liked,
    l.likes_count
  FROM public.lessons l
  WHERE l.id = p_lesson_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_guest_lesson_like(uuid, uuid, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_guest_lesson_like(uuid, uuid, boolean) TO anon;

CREATE POLICY "Admins can delete comments"
ON public.comments
FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'::public.app_role));