# こころの余白

「外に出る、その一歩のために。」をテーマにした、大学の創造工学発表向けコンテナシェルター体験アプリです。施設運営者が人数を入力し、利用者はログインせず空き状況や設備を確認できます。

## ローカルで試す

Node.js 20 以上を用意し、このフォルダーで以下を実行します。依存パッケージのインストールは不要です。

```sh
npm start
```

ブラウザーで `http://localhost:3000/` を開きます。管理画面は右上の「管理者」から開けます。初期データは半個室 1/4 人、共有ラウンジ 4/8 人、屋外デッキ 1/4 人、アンケート 10 件です。

デモの内容はブラウザーの localStorage、デモ管理者のログイン状態はタブの sessionStorage に保存されます。同じ URL とブラウザープロファイルで開いたタブ間に更新が反映されます。端末間で共有する場合は Firebase 接続モードを使います。

## GitHub Pages でデモを公開する

1. GitHub で公開リポジトリを作成します。リポジトリ名の例は `kokoro-no-yohaku` です。
2. 展開したプロジェクトを、隠しフォルダーの `.github/` も含めて `main` ブランチに登録します。`public/config.js` の `firebaseConfig` は `null` のまま使います。
3. リポジトリの **Settings → Pages → Build and deployment** で **Source** に **GitHub Actions** を選びます。
4. **Actions → GitHub Pages → Run workflow** で `main` を指定して実行します。成功すると、実行結果に公開 URL が表示されます。URL の例は `https://YOUR_USERNAME.github.io/kokoro-no-yohaku/` です。以降は `main` への更新で再公開されます。
5. 発表用 QR コードには、この公開 URL を使います。

作成直後の空のリポジトリへ Git で登録する場合は、展開したプロジェクトフォルダーで実行します。

```sh
git init -b main
git add .
git commit -m "Add Kokoro no Yohaku demo"
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

GitHub Pages 版では、管理操作とアンケート回答がブラウザーごとに保存されます。発表時に更新を見せるには、同じブラウザーで利用者タブと管理者タブを開きます。

## Firebase を設定して公開する

1. [Firebase Console](https://console.firebase.google.com/) でプロジェクトを作成します。「Firebase をウェブアプリに追加」で表示される設定オブジェクトを `public/config.js` の `null` と置き換えます。公開用ウェブ設定には通常 `apiKey`、`authDomain`、`projectId`、`appId` などが含まれます。
2. Firestore Database を本番環境モードで作成します。Authentication の「Sign-in method」で「メール／パスワード」を有効にし、「Users」で管理者アカウントを作成して UID を控えます。
3. 管理用端末で Firebase Admin SDK を使用できる認証情報を設定します。Google Cloud CLI の Application Default Credentials と、対象プロジェクトで Firebase Authentication ユーザーを更新できる権限を使用する場合は、以下を実行します。

   ```sh
   gcloud auth application-default login
   npm install --no-save --package-lock=false firebase-admin
   GCLOUD_PROJECT=YOUR_PROJECT_ID node scripts/grant-admin.mjs YOUR_ADMIN_UID
   ```

4. Firebase CLI で Firestore ルールとサイトを公開します。`YOUR_PROJECT_ID` には Firebase Console に表示されるプロジェクト ID を指定します。

   ```sh
   npx --yes firebase-tools login
   npx --yes firebase-tools deploy --only firestore:rules,hosting --project YOUR_PROJECT_ID
   ```

   Hosting サイトが未作成の場合は、Firebase Console の Hosting を開いてサイトを有効化します。公開対象は `public/` です。
5. CLI に表示された HTTPS の Hosting URL の末尾に `#admin` を付けて開き、管理者としてログインします。半個室、共有ラウンジ、屋外デッキを各 1 件登録し、別端末で利用者ページへの更新を確認します。匿名回答を試す場合は、発表用の独立した Firebase プロジェクトで実施するか、試験回答を Firebase Console で削除します。

## 発表用 QR コードを作る

Python を使って利用者向けの公開 URL を PNG にします。`https://YOUR_USERNAME.github.io/kokoro-no-yohaku/` は実際の公開 URL に置き換えます。

```sh
python -m pip install "qrcode[pil]"
python -c "import qrcode; qrcode.make('https://YOUR_USERNAME.github.io/kokoro-no-yohaku/').save('kokoro-qr.png')"
```

発表前にスマートフォンのカメラで QR コードを読み取り、モバイル回線や会場の Wi-Fi からアクセスできることを確かめます。短い公開 URL もスライドに併記します。

## データの扱いと表示条件

- Firestore の `containers` は読み取り公開です。変更は `admin: true` の管理者に限ります。定員は 1〜50 人、利用人数は 0〜定員の整数です。コンテナを削除するには、利用人数を 0 人にします。
- `surveys` は利用した空間、評価、今後利用したい空間、サーバー記録時刻を保存します。回答はログイン不要で、読み取りは管理者に限ります。回答項目は選択式です。
- 混雑表示は管理者が入力した人数から計算します。利用率 75% 以上で「残りわずか」、定員に達すると「満席」、定員 0 では「利用停止」と表示します。
- 過ごし方の提案には、選んだ希望と現在の空き状況を使います。
- 増設提案は回答 5 件以上で、希望回答が最多かつ全体の 40% 以上の空間を候補とします。そのうち、希望件数が定員を超えるか、利用率が 75% 以上の空間を表示します。未設置の空間も希望件数が定員 0 を上回るため候補に入ります。
- 発表用データのリセットはデモモードで使えます。Firebase 接続時の管理権限は Firebase Authentication のカスタムクレームと Firestore ルールで検証します。

## テスト

`npm test` で混雑表示の境界値と、アンケートの集計・増設提案を確認できます。ブラウザーでの操作は [発表当日マニュアル](PRESENTATION.md) を参照してください。
