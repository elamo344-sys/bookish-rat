-- HISTORICAL ONLY. Already applied according to owner. Do not rerun blindly.
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.books TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.friendships TO authenticated;
GRANT UPDATE (accepted) ON public.friendships TO authenticated;
GRANT SELECT, INSERT ON public.recommendations TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.recommendations_id_seq TO authenticated;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recommendations ENABLE ROW LEVEL SECURITY;
-- Realtime publication (already applied; duplicate membership can error)
ALTER PUBLICATION supabase_realtime ADD TABLE public.books, public.profiles, public.friendships, public.recommendations;
