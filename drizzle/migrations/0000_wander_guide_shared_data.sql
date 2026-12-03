ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS notify_email boolean NOT NULL DEFAULT true;

CREATE TABLE public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL, description text,
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.group_members (
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE TABLE public.group_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  email text NOT NULL,
  invited_by uuid NOT NULL DEFAULT auth.uid(),
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, email)
);
CREATE TABLE public.trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  group_id uuid REFERENCES public.groups(id) ON DELETE SET NULL,
  title text NOT NULL, destination text,
  start_date date, end_date date, notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.trip_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  day date, time text, title text NOT NULL, place text, done boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.group_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  path text NOT NULL, caption text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.perk_claims (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  perk_id text NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, perk_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.groups, public.group_members, public.group_invites, public.trips, public.trip_items, public.group_photos, public.perk_claims TO authenticated;
GRANT ALL ON public.groups, public.group_members, public.group_invites, public.trips, public.trip_items, public.group_photos, public.perk_claims TO service_role;

ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perk_claims ENABLE ROW LEVEL SECURITY;

CREATE INDEX group_members_user_idx ON public.group_members (user_id, group_id);
CREATE INDEX groups_owner_idx ON public.groups (owner_id);
CREATE INDEX group_invites_email_idx ON public.group_invites (lower(email));
CREATE INDEX trips_user_idx ON public.trips (user_id);
CREATE INDEX trips_group_idx ON public.trips (group_id);
CREATE INDEX trip_items_trip_idx ON public.trip_items (trip_id);
CREATE INDEX group_photos_group_idx ON public.group_photos (group_id, created_at DESC);

CREATE FUNCTION public.is_group_member(_g uuid, _u uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members WHERE group_id=_g AND user_id=_u)
$$;
CREATE FUNCTION public.is_group_owner(_g uuid, _u uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.groups WHERE id=_g AND owner_id=_u)
$$;
CREATE FUNCTION public.shares_group(_a uuid, _b uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members m1 JOIN public.group_members m2 ON m1.group_id=m2.group_id WHERE m1.user_id=_a AND m2.user_id=_b)
$$;
CREATE FUNCTION public.can_access_trip(_t uuid, _u uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.trips t WHERE t.id=_t AND (t.user_id=_u OR (t.group_id IS NOT NULL AND public.is_group_member(t.group_id,_u))))
$$;
REVOKE EXECUTE ON FUNCTION public.is_group_member(uuid,uuid), public.is_group_owner(uuid,uuid), public.shares_group(uuid,uuid), public.can_access_trip(uuid,uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_group_member(uuid,uuid), public.is_group_owner(uuid,uuid), public.shares_group(uuid,uuid), public.can_access_trip(uuid,uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users view own or groupmate profiles" ON public.profiles FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()) OR public.shares_group((select auth.uid()), user_id));

CREATE POLICY "members view group" ON public.groups FOR SELECT TO authenticated USING (owner_id = (select auth.uid()) OR public.is_group_member(id, (select auth.uid())));
CREATE POLICY "create group" ON public.groups FOR INSERT TO authenticated WITH CHECK (owner_id = (select auth.uid()));
CREATE POLICY "owner updates group" ON public.groups FOR UPDATE TO authenticated USING (owner_id = (select auth.uid()));
CREATE POLICY "owner deletes group" ON public.groups FOR DELETE TO authenticated USING (owner_id = (select auth.uid()));

CREATE POLICY "members view members" ON public.group_members FOR SELECT TO authenticated USING (public.is_group_member(group_id, (select auth.uid())));
CREATE POLICY "owner adds self" ON public.group_members FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND public.is_group_owner(group_id, (select auth.uid())));
CREATE POLICY "leave or owner removes" ON public.group_members FOR DELETE TO authenticated USING (user_id = (select auth.uid()) OR public.is_group_owner(group_id, (select auth.uid())));

CREATE POLICY "see invites" ON public.group_invites FOR SELECT TO authenticated USING (public.is_group_member(group_id, (select auth.uid())) OR lower(email) = lower((select auth.jwt()->>'email')));
CREATE POLICY "owner invites" ON public.group_invites FOR INSERT TO authenticated WITH CHECK (public.is_group_owner(group_id, (select auth.uid())) AND invited_by = (select auth.uid()));
CREATE POLICY "invitee responds" ON public.group_invites FOR UPDATE TO authenticated USING (lower(email) = lower((select auth.jwt()->>'email')));
CREATE POLICY "owner cancels invite" ON public.group_invites FOR DELETE TO authenticated USING (public.is_group_owner(group_id, (select auth.uid())));

CREATE POLICY "view trips" ON public.trips FOR SELECT TO authenticated USING (public.can_access_trip(id, (select auth.uid())));
CREATE POLICY "create trip" ON public.trips FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND (group_id IS NULL OR public.is_group_member(group_id, (select auth.uid()))));
CREATE POLICY "edit trip" ON public.trips FOR UPDATE TO authenticated USING (public.can_access_trip(id, (select auth.uid())));
CREATE POLICY "delete trip" ON public.trips FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE POLICY "items all" ON public.trip_items FOR ALL TO authenticated USING (public.can_access_trip(trip_id, (select auth.uid()))) WITH CHECK (public.can_access_trip(trip_id, (select auth.uid())));

CREATE POLICY "view photos" ON public.group_photos FOR SELECT TO authenticated USING (public.is_group_member(group_id, (select auth.uid())));
CREATE POLICY "add photo" ON public.group_photos FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()) AND public.is_group_member(group_id, (select auth.uid())));
CREATE POLICY "delete own photo" ON public.group_photos FOR DELETE TO authenticated USING (user_id = (select auth.uid()) OR public.is_group_owner(group_id, (select auth.uid())));

CREATE POLICY "own claims" ON public.perk_claims FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

CREATE FUNCTION public.add_owner_member() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN INSERT INTO public.group_members(group_id,user_id,role) VALUES (NEW.id, NEW.owner_id, 'owner'); RETURN NEW; END $$;
CREATE TRIGGER groups_add_owner AFTER INSERT ON public.groups FOR EACH ROW EXECUTE FUNCTION public.add_owner_member();

CREATE FUNCTION public.accept_invite(_invite uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g uuid;
BEGIN
  SELECT group_id INTO g FROM public.group_invites WHERE id=_invite AND status='pending' AND lower(email)=lower(auth.jwt()->>'email');
  IF g IS NULL THEN RAISE EXCEPTION 'Invite not found'; END IF;
  INSERT INTO public.group_members(group_id,user_id) VALUES (g, auth.uid()) ON CONFLICT DO NOTHING;
  UPDATE public.group_invites SET status='accepted' WHERE id=_invite;
  RETURN g;
END $$;
REVOKE EXECUTE ON FUNCTION public.accept_invite(uuid) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.accept_invite(uuid) TO authenticated;

CREATE POLICY "group photo read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='group-photos' AND public.is_group_member(((storage.foldername(name))[1])::uuid, (select auth.uid())));
CREATE POLICY "group photo upload" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='group-photos' AND public.is_group_member(((storage.foldername(name))[1])::uuid, (select auth.uid())));
CREATE POLICY "group photo delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='group-photos' AND owner = (select auth.uid()));
CREATE POLICY "avatar read" ON storage.objects FOR SELECT TO authenticated USING (bucket_id='avatars' AND ((storage.foldername(name))[1] = (select auth.uid())::text OR public.shares_group((select auth.uid()), ((storage.foldername(name))[1])::uuid)));
CREATE POLICY "avatar write" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='avatars' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "avatar update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id='avatars' AND (storage.foldername(name))[1] = (select auth.uid())::text);