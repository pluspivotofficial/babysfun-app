-- 使用量（Sketchbook 管理画面「計測」）
-- 1) AI解析のトークン数を残す（料金の目安を出すため）
alter table public.ai_analyses add column if not exists input_tokens int;
alter table public.ai_analyses add column if not exists output_tokens int;

-- 2) 期間の使用量をまとめて返す（管理者だけ）。日付は日本時間
create or replace function public.admin_usage(p_from date, p_to date)
returns jsonb
language plpgsql stable security definer set search_path = public, storage as $$
declare
  t0 timestamptz := (p_from::timestamp at time zone 'Asia/Tokyo');
  t1 timestamptz := ((p_to + 1)::timestamp at time zone 'Asia/Tokyo');
  out jsonb;
begin
  if not public.is_app_admin() then raise exception 'not allowed'; end if;
  select jsonb_build_object(
    'ai_models', coalesce((select jsonb_agg(x) from (
      select model, count(*)::int as n, count(*) filter (where ok)::int as ok,
        round(avg(seconds) filter (where ok), 1) as sec,
        coalesce(sum(input_tokens), 0)::bigint as input_tokens, coalesce(sum(output_tokens), 0)::bigint as output_tokens,
        count(*) filter (where input_tokens is null)::int as no_tokens
      from ai_analyses where created_at >= t0 and created_at < t1 group by model order by model) x), '[]'::jsonb),
    'ai_facilities', coalesce((select jsonb_agg(x) from (
      select f.code, f.name, count(*)::int as n, count(*) filter (where a.ok)::int as ok,
        coalesce(sum(a.input_tokens), 0)::bigint as input_tokens, coalesce(sum(a.output_tokens), 0)::bigint as output_tokens
      from ai_analyses a join facilities f on f.id = a.facility_id
      where a.created_at >= t0 and a.created_at < t1 group by f.code, f.name order by count(*) desc) x), '[]'::jsonb),
    'ai_days', coalesce((select jsonb_agg(x) from (
      select (created_at at time zone 'Asia/Tokyo')::date as d, count(*)::int as n, count(*) filter (where ok)::int as ok
      from ai_analyses where created_at >= t0 and created_at < t1 group by 1 order by 1) x), '[]'::jsonb),
    'labo_facilities', coalesce((select jsonb_agg(x) from (
      select coalesce(f.code, '—') as code, coalesce(f.name, '—') as name, count(*)::int as calls,
        coalesce(sum((e.params->>'count')::int), 0)::bigint as records, coalesce(sum((e.params->>'bytes')::bigint), 0)::bigint as bytes,
        max(e.t) as last_at
      from events e left join facilities f on f.id = e.facility_id
      where e.type = 'labo_api' and e.t >= t0 and e.t < t1 group by f.code, f.name order by count(*) desc) x), '[]'::jsonb),
    'labo_days', coalesce((select jsonb_agg(x) from (
      select (t at time zone 'Asia/Tokyo')::date as d, count(*)::int as calls
      from events where type = 'labo_api' and t >= t0 and t < t1 group by 1 order by 1) x), '[]'::jsonb),
    'db_bytes', pg_database_size(current_database()),
    'storage', coalesce((select jsonb_agg(x) from (
      select bucket_id as bucket, count(*)::int as files, coalesce(sum((metadata->>'size')::bigint), 0)::bigint as bytes
      from storage.objects group by bucket_id order by bucket_id) x), '[]'::jsonb)
  ) into out;
  return out;
end $$;
revoke all on function public.admin_usage(date, date) from public, anon;
grant execute on function public.admin_usage(date, date) to authenticated;
