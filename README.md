# おうちごはん（baby's fun!）

保育園の給食とおうちのごはんをつなぐアプリです。3つの画面があります。

| 画面 | URL | 使う人 | ログイン |
| --- | --- | --- | --- |
| 保護者アプリ | `/app` | 保護者 | メール（パスワード または メールのリンク）＋ 招待コード |
| 園の入力画面 | `/staff` | 保育士 | 保育園ID（BF-xxxx）＋ 4桁のPIN |
| Sketchbook 管理画面 | `/admin` | Sketchbook の担当者 | メール＋パスワード（`app_admins` に登録した人だけ） |

- 技術：Next.js 16（App Router / TypeScript）、Supabase（認証・Postgres・Storage）、Vercel で公開
- 画面の試作（HTML）は `prototype/`、仕様は `docs/spec/`（staff.md・admin.md・parent.md）

## フォルダ

```
src/app/app/        保護者アプリ
src/app/staff/      園の入力画面
src/app/admin/      Sketchbook 管理画面
src/app/api/        サーバー処理（写真のAI解析など）
src/lib/domain/     献立・記録・栄養の計算（3つの画面で共通）
src/lib/supabase/   Supabase への接続
supabase/migrations/ データベースの定義（テーブル・アクセス制御・関数）
scripts/seed.mjs    デモデータの投入
```

## データの守り方

- すべてのテーブルで行単位のアクセス制御（RLS）を有効にしています。保護者は自分の家族の子どもの、**園が配信した記録だけ**を読めます（下書きは見えません）。保育士は自分の園のデータだけを扱えます。
- 保育士の PIN は bcrypt でハッシュ化して保存し、5回まちがえると15分ロックします。
- 写真は非公開の Storage に保存し、園が「保護者に見せる」にした写真だけを保護者が見られます。
- `SUPABASE_SERVICE_ROLE_KEY` と `ANTHROPIC_API_KEY` はサーバー専用です。ブラウザに出る `NEXT_PUBLIC_` の付いた変数には入れないでください。

## 手元で動かす

Docker が必要です。

```bash
npm install
npx supabase start          # ローカルの Supabase を起動し、supabase/migrations を適用
cp .env.example .env.local  # npx supabase status で表示される URL・anon key・service_role key を書く
node --env-file=.env.local scripts/seed.mjs   # デモデータ
npm run dev
```

デモのログイン（ローカルのデモデータだけ）：

- 管理：`admin@example.com`
- 保護者：`tanaka@example.com`（ほか `sato@` `kato@` `ito@` `suzuki@`）
- パスワード：`ouchigohan-demo`
- 保育士：保育園ID `BF-0001`、さとう（園長）PIN `1234`・たなか `2222`・すずき `3333`

献立のデモデータは「先週の月曜から4週分」です。日付を指定して確かめるときは `?date=2026-12-15` のように付けます。

## 本番の Supabase に反映する

1. Supabase のダッシュボードでプロジェクトを開き、Project Settings → API で URL・anon key・service_role key を確認します。
2. データベースの定義を反映します。

   ```bash
   npx supabase login
   npx supabase link --project-ref <プロジェクトのID>
   npx supabase db push
   ```

   データベースのパスワードを使わずに、管理APIのトークンだけで反映することもできます（クラウド環境ではこちらを使います）。

   ```bash
   node scripts/deploy-remote.mjs <プロジェクトのID>          # 未反映の一覧を確認
   node scripts/deploy-remote.mjs <プロジェクトのID> --apply  # 反映
   ```

3. Authentication → URL Configuration の Site URL を公開する URL（例 `https://app.babysfun.jp`）にし、Redirect URLs に `https://app.babysfun.jp/auth/callback` を追加します。
4. 最初の管理者を登録します。Authentication → Users で管理者のユーザーを作り、SQL Editor で次を実行します。

   ```sql
   insert into app_admins (user_id, name) values ('<ユーザーのID>', '<名前>');
   ```

   デモデータ（`scripts/seed.mjs`）は本番には入れないでください。

## Vercel で公開する

1. Vercel で GitHub の `babysfun-app` を取り込みます（Framework は Next.js のまま）。
2. Environment Variables に次を入れます。
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ANTHROPIC_API_KEY`（写真のAI解析を使うとき）
3. Settings → Domains で独自ドメインを設定します。

### 運営会社名を利用者に見せないために

- 公開 URL は独自ドメインにします（`*.vercel.app` には Vercel のチーム名やプロジェクト名が入ることがあります）。
- Supabase の Authentication → Emails → SMTP Settings で、自社ドメインの送信元とメールの差出人名（例：おうちごはん）を設定します。初期設定のままだと差出人が「Supabase Auth」になります。
- GitHub リポジトリは非公開のまま運用します。
