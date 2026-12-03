ALTER POLICY "Users view own or groupmate profiles" ON public.profiles USING(user_id=(select auth.uid()));
CREATE FUNCTION public.group_member_names(_group uuid) RETURNS TABLE(user_id uuid, display_name text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT p.user_id,p.display_name FROM public.profiles p JOIN public.group_members m ON m.user_id=p.user_id WHERE m.group_id=_group AND public.is_group_member(_group,auth.uid())
$$;
REVOKE ALL ON FUNCTION public.group_member_names(uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.group_member_names(uuid) TO authenticated,service_role;