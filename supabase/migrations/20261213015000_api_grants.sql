-- アプリ（ログイン済みユーザー）から表を読み書きできるように、権限を明示的に付ける。
-- 新しい Supabase プロジェクトは、新しく作った表を自動では API に公開しないため、
-- これがないと RLS で許可した行も読めない（例：管理者ログインで app_admins が読めない）。
-- 行ごとの見え方は従来どおり RLS で絞り込む。未ログイン（anon）には何も付けない。

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;

-- PIN の照合は、サーバー側（service_role）からだけ呼べるようにする
revoke execute on function public.verify_staff_pin(uuid, text) from public, anon, authenticated;

-- PIN のハッシュはログイン済みユーザーにも見せない。
-- 表全体への SELECT があると列ごとの取り消しが効かないため、表の SELECT を外して、列ごとに付け直す。
revoke select on public.staff_accounts from authenticated;
grant select (id, facility_id, user_id, name, role, active, failed_attempts, locked_until, tutorial_done, created_at)
  on public.staff_accounts to authenticated;
