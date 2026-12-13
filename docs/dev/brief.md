# 実装の共通ルール（エージェント向け）

- リポジトリ: /home/user/babysfun-app（ブランチ claude/production-app）。**git commit / push はしない**（まとめ役がやる）。他のエージェントも同時に同じ作業ツリーで作業しているので、自分の担当外のファイルは触らない。共通ファイルの変更が必要なら最小限にし、最終報告で必ず書く。
- スタック: Next.js 16（App Router, TypeScript, src/）。**AGENTS.md を読むこと**：Next 16 は学習データと違う（middleware→proxy、`params`/`searchParams` は Promise、など）。迷ったら node_modules/next/dist/docs/ を読む。Tailwind は使わない。スタイルは src/app/globals.css の既存クラス（試作と同じ名前：card, chip, btn, tabs, tab, kid, sheet ...）と、必要なら各画面の CSS Modules。
- Supabase: ローカルで起動済み（API http://127.0.0.1:54321、DB postgresql://postgres:postgres@127.0.0.1:54322/postgres）。.env.local に URL・anon・service_role キーあり。スキーマは supabase/migrations/*.sql を読むこと。RLS 前提。サーバー側は `@/lib/supabase/server` の createClient（ログイン中の人の権限）、ブラウザは `@/lib/supabase/client`。service_role（`@/lib/supabase/admin`）は本当に必要なときだけ。
  - DB の追加・変更が必要なら、新しいマイグレーションファイルを `supabase/migrations/2026121301XXXX_<担当>_<内容>.sql`（XXXX は担当ごとに: staff=1000番台, admin=2000番台, parentA=3000番台, parentB=4000番台）で作り、`psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f <file>` で適用。既存マイグレーションは書き換えない。RLS を必ず付ける。
  - デモデータ: `node --env-file=.env.local scripts/seed.mjs`（何度実行してもよい）。ログイン: 管理 admin@example.com / 保護者 tanaka@example.com, sato@, kato@, ito@, suzuki@（パスワードはすべて ouchigohan-demo）/ 保育士 保育園ID BF-0001・さとう(園長) PIN 1234・たなか 2222・すずき 3333。
  - 献立は先週月曜から4週分（日曜なし）。試作の「今日」（11/10）の献立と同じ日は 2026-12-15（火）。今日（JST）は 2026-12-13（日）なので、確認は `?date=2026-12-15` のように日付を指定できるようにしておくとよい（`@/lib/dates` の pickDate）。
- 共通の部品（読むこと、必要なら使う）: `src/lib/domain/*`（定数・型・献立の展開 expandItems / dishesFor・記録の状態 childState）、`src/lib/dates.ts`、`src/lib/events.ts`（logEvent サーバーアクション）、`src/lib/auth/roles.ts`（getRole, requireStaff/Admin/Parent）、`src/lib/content`（試作の固定データ data.json）、`src/components/icons.tsx`、`src/components/parent/Shell.tsx`、`src/lib/parent/*`。
- 仕様: docs/spec/staff.md・admin.md・parent.md・parent-data.json。試作の見た目・文言・動きを忠実に再現する。試作の不具合として仕様書に挙がっているもの（§7 など）は直す。試作だけの仕組み（テスト用パネル、localStorage、固定日付、サンプル表示）は本番の仕組みに置き換える。
- 画面の文言は日本語。アクセシビリティ（role/aria-selected/aria-pressed、ラベル、44px以上のタップ領域）を保つ。
- 確認: `npx tsc --noEmit` と `npx eslint <自分のファイル>` を通す。自分専用のポートで dev サーバーを起動（staff=3101, admin=3102, parentA=3103, parentB=3104。`npx next dev -p <port>` をバックグラウンドで）し、Playwright（require('playwright') が使える。chromium.launch() でOK）でログインから主要な操作まで実際に動かして、スクリーンショット（deviceScaleFactor:1、自分で確認用）で見た目を確かめる。終わったら dev サーバーを止める。`next build` は他の作業と衝突するので実行しない。
- 最終報告（日本語、30行以内）: 作った画面・ルート、追加したマイグレーション、共通ファイルへの変更、確認した操作、未対応・判断が必要な点。
