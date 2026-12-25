ALTER TABLE public.comments ADD COLUMN parent_id uuid REFERENCES public.comments(id) ON DELETE CASCADE, ADD COLUMN is_admin_reply boolean NOT NULL DEFAULT false;
CREATE INDEX comments_parent_id_idx ON public.comments(parent_id);
CREATE POLICY "Admins can read every comment" ON public.comments FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE OR REPLACE FUNCTION public.validate_comment_reply() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE parent_lesson uuid; parent_parent uuid;
BEGIN
 IF TG_OP = 'UPDATE' AND (NEW.parent_id IS DISTINCT FROM OLD.parent_id OR NEW.lesson_id IS DISTINCT FROM OLD.lesson_id OR NEW.user_id IS DISTINCT FROM OLD.user_id) THEN RAISE EXCEPTION 'Comment identity cannot be changed'; END IF;
 IF NEW.parent_id IS NOT NULL THEN
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid() OR NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Only admins can reply'; END IF;
  SELECT lesson_id, parent_id INTO parent_lesson, parent_parent FROM public.comments WHERE id = NEW.parent_id FOR UPDATE;
  IF NOT FOUND OR parent_lesson IS DISTINCT FROM NEW.lesson_id OR parent_parent IS NOT NULL THEN RAISE EXCEPTION 'Invalid parent comment'; END IF;
  IF char_length(btrim(NEW.content)) < 1 OR char_length(NEW.content) > 1000 THEN RAISE EXCEPTION 'Invalid reply content'; END IF;
  NEW.content := btrim(NEW.content);
  NEW.is_admin_reply := true;
 ELSE NEW.is_admin_reply := false;
 END IF;
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.validate_comment_reply() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER validate_comment_reply BEFORE INSERT OR UPDATE ON public.comments FOR EACH ROW EXECUTE FUNCTION public.validate_comment_reply();