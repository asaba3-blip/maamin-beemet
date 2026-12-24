REVOKE ALL ON FUNCTION public.create_guest_comment(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_guest_lesson_like(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_guest_lesson_like(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_guest_comment(uuid, text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_guest_lesson_like(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_guest_lesson_like(uuid, uuid, boolean) TO service_role;