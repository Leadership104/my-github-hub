CREATE TABLE public.user_links (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL DEFAULT auth.uid(), title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 60), url text NOT NULL CHECK (url ~* '^https?://' AND char_length(url) <= 2000), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, DELETE ON public.user_links TO authenticated;
GRANT ALL ON public.user_links TO service_role;
ALTER TABLE public.user_links ENABLE ROW LEVEL SECURITY;
CREATE INDEX user_links_user_id_idx ON public.user_links (user_id);
CREATE POLICY "own links select" ON public.user_links FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "own links insert" ON public.user_links FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "own links delete" ON public.user_links FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);