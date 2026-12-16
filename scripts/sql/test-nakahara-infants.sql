-- 武蔵中原の乳児クラス（0〜2歳）に、テスト用の園児10人と、その保護者のログイン用アカウント10個を作る。
-- 1人ずつ別の家族で、保護者のアカウントはもう家族とつながっている（招待コードの入力はいらない）。
-- Supabase の SQL Editor に貼って Run。何度実行しても増えない（パスワードは最初に作ったときだけ表示）。
-- メールアドレスは example.com（実在しない、テスト用に決められたドメイン）なので、メールは届かない。
-- 消すときは test-nakahara-infants-cleanup.sql。

create temp table if not exists _test_infant_pw (no int primary key, email text, password text);

do $$
declare
  fac uuid;
  n_fac int;
  d0 date := (now() at time zone 'Asia/Tokyo')::date;
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  pwchars text := 'abcdefghjkmnpqrstuvwxyz23456789';
  c record;
  cls uuid;
  fam uuid;
  uid uuid;
  code text;
  pw text;
  em text;
  i int;
begin
  select count(*), min(id::text)::uuid into n_fac, fac from facilities where name like '%武蔵中原%';
  if n_fac <> 1 then raise exception '「武蔵中原」を含む園が % 件あります（1件のときだけ実行できます）', n_fac; end if;

  for c in select * from (values
      (1,  'テスト ひなた', 'ひなたちゃん', '女児', 6,  'baby',   '初期',   0, '{}'::text[]),
      (2,  'テスト そうま', 'そうまくん',   '男児', 8,  'baby',   '中期',   0, '{卵}'::text[]),
      (3,  'テスト めい',   'めいちゃん',   '女児', 10, 'baby',   '後期',   0, '{}'::text[]),
      (4,  'テスト れん',   'れんくん',     '男児', 12, 'baby',   '完了期', 1, '{乳}'::text[]),
      (5,  'テスト ゆな',   'ゆなちゃん',   '女児', 15, 'infant', null,     1, '{}'::text[]),
      (6,  'テスト はると', 'はるとくん',   '男児', 18, 'infant', null,     1, '{小麦}'::text[]),
      (7,  'テスト さき',   'さきちゃん',   '女児', 21, 'infant', null,     1, '{}'::text[]),
      (8,  'テスト りく',   'りくくん',     '男児', 25, 'infant', null,     2, '{えび,かに}'::text[]),
      (9,  'テスト あん',   'あんちゃん',   '女児', 29, 'infant', null,     2, '{}'::text[]),
      (10, 'テスト たいが', 'たいがくん',   '男児', 33, 'infant', null,     2, '{落花生}'::text[])
    ) t(no, name, call_name, sex, months, typ, stage, age, allergies) loop

    -- クラス（名簿の取り込みと同じ「0歳クラス」の形。すでにあれば使う）
    insert into classes (facility_id, name, age_label, sort) values (fac, c.age || '歳クラス', c.age || '歳', c.age)
      on conflict (facility_id, name) do nothing;
    select id into cls from classes where facility_id = fac and name = c.age || '歳クラス';

    -- 家族
    select id into fam from families where facility_id = fac and labo_family_id = 'TEST-IF' || lpad(c.no::text, 2, '0');
    if fam is null then
      loop
        code := '';
        for i in 1..8 loop
          code := code || substr(chars, 1 + floor(random() * length(chars))::int, 1);
          if i = 4 then code := code || '-'; end if;
        end loop;
        exit when not exists (select 1 from families where invite_code = code);
      end loop;
      insert into families (facility_id, last_name, invite_code, labo_family_id)
        values (fac, 'テスト', code, 'TEST-IF' || lpad(c.no::text, 2, '0')) returning id into fam;
    end if;

    -- 園児
    insert into children (facility_id, class_id, family_id, labo_child_id, name, call_name, sex, birth_date, age_label, type, stage, allergies, sort)
    values (fac, cls, fam, 'TEST-I' || lpad(c.no::text, 2, '0'), c.name, c.call_name, c.sex,
            date_trunc('month', d0 - make_interval(months => c.months))::date,
            case when c.months < 12 then c.months || 'ヶ月' else c.age || '歳' end,
            c.typ::child_type, c.stage::weaning_stage, c.allergies, 800 + c.months)
    on conflict (facility_id, labo_child_id) do nothing;

    -- 保護者のログイン用アカウント（メール確認済みとして作る）
    em := 'nakahara-test' || lpad(c.no::text, 2, '0') || '@example.com';
    select id into uid from auth.users where email = em;
    if uid is null then
      pw := '';
      for i in 1..12 loop pw := pw || substr(pwchars, 1 + floor(random() * length(pwchars))::int, 1); end loop;
      uid := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                              confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', em,
              extensions.crypt(pw, extensions.gen_salt('bf')), now(),
              '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', em, 'email_verified', true),
              'email', now(), now(), now());
      insert into _test_infant_pw values (c.no, em, pw) on conflict (no) do nothing;
    end if;
    insert into family_members (family_id, user_id, consent_at) values (fam, uid, now()) on conflict do nothing;
  end loop;
end $$;

-- 結果：ログイン用のメールとパスワード（パスワードは最初に作ったときだけ出る。控えておく）
select ch.labo_child_id as no, ch.name || '（' || ch.age_label || '）' as 園児, cl.name as クラス,
       u.email as ログインのメール, coalesce(pw.password, '（作成済み・表示なし）') as パスワード, f.invite_code as 招待コード
from children ch
join facilities fa on fa.id = ch.facility_id
join classes cl on cl.id = ch.class_id
join families f on f.id = ch.family_id
join family_members fm on fm.family_id = f.id
join auth.users u on u.id = fm.user_id and u.email like 'nakahara-test%@example.com'
left join _test_infant_pw pw on pw.email = u.email
where fa.name like '%武蔵中原%' and ch.labo_child_id like 'TEST-I%'
order by ch.labo_child_id;
