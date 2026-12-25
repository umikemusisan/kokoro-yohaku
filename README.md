# こころの余白

「外に出る、その一歩のために。」をテーマにした、大学の創造工学発表向けのシェルター体験アプリです。一人用の部屋を色分けしたブロックで表し、現在の配置を2D立面図で確認できます。利用者はログインせず部屋の設備や空き状況を確認し、次に利用したい部屋を提案できます。管理者は希望の集計を見ながら、地上で横につなげたり、既存のブロックの上に積んだりして、配置を検討できます。

## ローカルで試す

Node.js 20 以上を用意し、このフォルダーで以下を実行します。依存パッケージのインストールは不要です。

```sh
npm start
```

ブラウザーで `http://localhost:3000/` を開きます。管理画面は右上の「管理者」から開けます。各公園のデモは、自習スペース、クッション、ベッド、動物、運動が1室ずつ並びます。最初に表示する鶴舞公園は空き3室です。「いまの空き状況」で公園を選ぶと、その公園の利用状況、立面図、アンケートの送信先が切り替わります。

デモの内容はブラウザーの localStorage、デモ管理者のログイン状態はタブの sessionStorage に保存されます。同じブラウザープロファイルとオリジンで、同じ公園を選んだタブに更新が反映されます。端末間で共有する場合は Firebase 接続モードを使います。デモのデータは公園ごとに保存され、リセットすると選択中の公園の配置と回答が初期状態に戻ります。

## GitHub Pages でデモを公開する

1. GitHub で公開リポジトリを作成します。リポジトリ名の例は `kokoro-yohaku` です。
2. 展開したプロジェクトを、隠しフォルダーの `.github/` も含めて `main` ブランチに登録します。`public/config.js` の `firebaseConfig` は `null` のまま使います。
3. リポジトリの **Settings → Pages → Build and deployment** で **Source** に **GitHub Actions** を選びます。
4. **Actions → GitHub Pages → Run workflow** で `main` を指定して実行します。成功すると、実行結果に公開 URL が表示されます。このプロジェクトの公開先は `https://umikemusisan.github.io/kokoro-yohaku/` です。別のリポジトリに公開した場合は、その公開 URL を使います。以降は `main` への更新で再公開されます。
5. 発表用 QR コードには、この公開 URL を使います。

作成直後の空のリポジトリへ Git で登録する場合は、展開したプロジェクトフォルダーで実行します。

```sh
git init -b main
git add .
git commit -m "Add Kokoro no Yohaku demo"
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

GitHub Pages 版の空き状況は発表用のデモデータです。同じブラウザーで利用者タブと管理者タブを開き、両方で同じ公園を選ぶと更新を実演できます。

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
5. CLI に表示された HTTPS の Hosting URL の末尾に `#admin` を付けて開き、管理者としてログインします。管理画面で公園を選び、最初のブロックを1階1番に登録して、必要な部屋を追加します。空き状況と立面図への反映を別の端末で確認します。匿名回答を試す場合は、発表用の独立した Firebase プロジェクトで実施するか、試験回答を Firebase Console で削除します。

## 発表用 QR コードを作る

公開サイト用の PNG はページ最下部の「発表用QRコード」から保存できます。別の URL で公開する場合は、次の手順で作成します。

Python を使って利用者向けの公開 URL を PNG にします。別のリポジトリや Firebase Hosting で公開した場合は、コマンド内の URL をその公開先に差し替えます。

```sh
python -m pip install "qrcode[pil]"
python -c "import qrcode; qrcode.make('https://umikemusisan.github.io/kokoro-yohaku/').save('kokoro-qr.png')"
```

発表前にスマートフォンのカメラで QR コードを読み取り、モバイル回線や会場の Wi-Fi からアクセスできることを確かめます。短い公開 URL もスライドに併記します。

## データの扱いと表示条件

- 鶴舞公園は従来の Firestore パスを使用します。他の公園は `locations/{locationId}` の下に `blocks`、`blockLayout`、`blockSurveys` を持ちます。`blocks` に部屋の種類、位置、利用状況を記録します。読み取りは公開で、追加・変更・削除は `admin: true` の管理者に限ります。各室は一人用です。地上には横に最大20室を配置でき、上段には地上のブロックがある位置に1室ずつ追加できます。削除する部屋は空室にします。地上では、上に部屋がなく、地上の列の端にある部屋を削除できます。
- `blockSurveys` に利用した種類、評価、今後利用したい種類、利用者が入力した部屋の提案、サーバー記録時刻を保存します。回答にログインは不要で、回答データの読み取りは管理者に限ります。新しい部屋の提案は24文字まで入力できます。
- 従来の `containers`、`surveys`、`rooms`、`roomSurveys` は従来版のデータです。ブロック版で使用する配置は管理画面から `blocks` に登録します。
- 立面図でブロックを選ぶと、その部屋の種類、設備、空き状況を確認できます。過ごし方の提案には、選んだ希望と現在の空き状況を使います。
- 管理者は希望の集計を確認し、既存の種類を追加できます。「この案で追加」を押すと、アンケートで提案された名前が追加フォームに入力されます。「接続位置」で場所を選び、「個室を追加」を押します。立面図は部屋の組み合わせを検討するための発表用のモデルです。
- 発表用データのリセットはデモモードで使えます。Firebase 接続時の管理権限は Firebase Authentication のカスタムクレームと Firestore ルールで検証します。

## テスト

`npm test` で配置のルールと、アンケートの集計・増設提案を確認できます。ブラウザーでの操作は [発表当日マニュアル](PRESENTATION.md) を参照してください。
