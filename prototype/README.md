# おうちごはん 保護者アプリ（画面の試作）

baby's fun! おうちごはんの保護者向けアプリの画面を、ブラウザでそのまま動くHTMLにしたものです。
UIデザインの修正と確認のためのリポジトリで、本番のアプリではありません。

## ファイル

| ファイル | 中身 |
| --- | --- |
| `index.html` | 保護者アプリ本体（画面・見た目・動き）。CSSも `<style>` に入っています |
| `shared.js` | サンプルデータと共通の処理（園の記録・献立・栄養の計算など） |
| `screens.html` | 全画面をiPhone幅で並べた一覧 |

ビルドは不要です。HTMLを編集して保存すれば、そのまま反映されます。

## 見かた

- **GitHub Pagesで公開する**：Settings → Pages → Branch を `main` / `(root)` にして保存。
  `https://<アカウント>.github.io/<リポジトリ名>/screens.html` で一覧が開きます。
  公開範囲に注意してください（実在の子どもの情報は入れないこと）。
- **手元で開く**：このフォルダで `python3 -m http.server 8000` を実行し、`http://localhost:8000/screens.html` を開く。
  （`index.html` をダブルクリックでも動きますが、一覧の表示はブラウザによって制限されることがあります）

## URLで画面を直接開く

`index.html?family=tanaka&screen=nutri&home=ab&demo=1` のようにすると、その画面から開きます。

| パラメーター | 意味 |
| --- | --- |
| `family` | サンプルの家族。`tanaka`（9ヶ月・2歳・3歳）、`sato`、`kato`、`ito`、`suzuki`（離乳食の子だけ） |
| `screen` | `home` `today` `from` `daily` `food` `homelog` `nutri` `tonight` `plan` `recipe` `shop` `shokuiku` `settings` |
| `kid` | きょうだいの何人目を表示するか（0から） |
| `tab` / `week` | 「園から」のタブ（`daily` / `menu`）と週（0：今週、1：来週、2：1ヶ月） |
| `home` | `ab`：ホームの形を選ぶ画面を飛ばす／`welcome`：その画面を出す |
| `demo` | `1`：今日の記録を「園から配信済み」の状態で入れる |

## 画面一覧

| No | 画面 | URL |
| --- | --- | --- |
| 01 | 初回：ホームの形を選ぶ | `index.html?family=tanaka&screen=home&demo=1&home=welcome` |
| 02 | ホーム | `index.html?family=tanaka&screen=home&demo=1&home=ab` |
| 03 | 今日の園ごはん（くわしく） | `index.html?family=tanaka&screen=today&demo=1&home=ab` |
| 04 | 園から：今日の記録 | `index.html?family=tanaka&screen=from&demo=1&home=ab&tab=daily` |
| 05 | 園から：献立表（今週） | `index.html?family=tanaka&screen=from&demo=1&home=ab&tab=menu&week=0` |
| 06 | 園から：献立表（1ヶ月） | `index.html?family=tanaka&screen=from&demo=1&home=ab&tab=menu&week=2` |
| 07 | 0歳：今日の食事記録 | `index.html?family=tanaka&screen=daily&demo=1&home=ab` |
| 08 | 0歳：食材チェック | `index.html?family=tanaka&screen=food&demo=1&home=ab` |
| 09 | おうちごはん：記録 | `index.html?family=tanaka&screen=homelog&demo=1&home=ab` |
| 10 | 栄養レポート | `index.html?family=tanaka&screen=nutri&demo=1&home=ab` |
| 11 | 今夜のごはん | `index.html?family=tanaka&screen=tonight&demo=1&home=ab` |
| 12 | 作り置き | `index.html?family=tanaka&screen=plan&demo=1&home=ab` |
| 13 | レシピ | `index.html?family=tanaka&screen=recipe&demo=1&home=ab` |
| 14 | 買い物リスト | `index.html?family=tanaka&screen=shop&demo=1&home=ab` |
| 15 | 食育 | `index.html?family=tanaka&screen=shokuiku&demo=1&home=ab` |
| 16 | 設定 | `index.html?family=tanaka&screen=settings&demo=1&home=ab` |
| 17 | ホーム（きょうだい切り替え後） | `index.html?family=tanaka&screen=home&demo=1&home=ab&kid=1` |
| 18 | 園から：献立表（離乳食の子だけの家庭） | `index.html?family=suzuki&screen=from&demo=1&home=ab&tab=menu&week=0` |
| 19 | ホーム（離乳食の子だけの家庭） | `index.html?family=suzuki&screen=home&demo=1&home=ab` |

## 注意

- 写真の部分は仮の枠です。文言・数値は試作用のサンプルです。
- 入力した内容はブラウザのlocalStorageに保存されます。リセットするときはブラウザのサイトデータを削除してください。
- 本番のアプリは、この画面をもとにCapacitorでiOS／Androidアプリにします。
