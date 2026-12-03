ALTER TABLE public.trips ADD COLUMN trip_data jsonb;
CREATE TABLE public.group_messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, user_id uuid NOT NULL DEFAULT auth.uid(), message text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, DELETE ON public.group_messages TO authenticated;
GRANT ALL ON public.group_messages TO service_role;
ALTER TABLE public.group_messages ENABLE ROW LEVEL SECURITY;
CREATE INDEX group_messages_group_time_idx ON public.group_messages(group_id, created_at DESC);
CREATE INDEX group_messages_user_idx ON public.group_messages(user_id);
CREATE POLICY "Members read messages" ON public.group_messages FOR SELECT TO authenticated USING(public.is_group_member(group_id,(select auth.uid())));
CREATE POLICY "Members send messages" ON public.group_messages FOR INSERT TO authenticated WITH CHECK(user_id=(select auth.uid()) AND public.is_group_member(group_id,(select auth.uid())));
CREATE POLICY "Authors delete messages" ON public.group_messages FOR DELETE TO authenticated USING(user_id=(select auth.uid()));
CREATE FUNCTION public.guard_shared_ownership() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
IF TG_TABLE_NAME='trips' THEN
 IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN RAISE EXCEPTION 'Trip ownership cannot be changed'; END IF;
 IF NEW.group_id IS DISTINCT FROM OLD.group_id AND (OLD.user_id IS DISTINCT FROM auth.uid() OR (NEW.group_id IS NOT NULL AND NOT public.is_group_member(NEW.group_id,auth.uid()))) THEN RAISE EXCEPTION 'Only the trip owner can change sharing to a group they belong to'; END IF;
ELSIF TG_TABLE_NAME='groups' THEN
 IF NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN RAISE EXCEPTION 'Group ownership cannot be changed'; END IF;
ELSIF TG_TABLE_NAME='group_invites' THEN
 IF NEW.group_id IS DISTINCT FROM OLD.group_id OR NEW.email IS DISTINCT FROM OLD.email OR NEW.invited_by IS DISTINCT FROM OLD.invited_by THEN RAISE EXCEPTION 'Invitation recipient and group cannot be changed'; END IF;
END IF;
RETURN NEW;
END $$;
CREATE TRIGGER guard_trip_ownership BEFORE UPDATE ON public.trips FOR EACH ROW EXECUTE FUNCTION public.guard_shared_ownership();
CREATE TRIGGER guard_group_ownership BEFORE UPDATE ON public.groups FOR EACH ROW EXECUTE FUNCTION public.guard_shared_ownership();
CREATE TRIGGER guard_invite_recipient BEFORE UPDATE ON public.group_invites FOR EACH ROW EXECUTE FUNCTION public.guard_shared_ownership();
ALTER POLICY "edit trip" ON public.trips WITH CHECK(user_id=(select auth.uid()) OR (group_id IS NOT NULL AND public.is_group_member(group_id,(select auth.uid()))));