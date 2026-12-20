# 次世代工学研究室

[三条市立大学 工学部 次世代工学研究室のWebサイト](https://nextgen-engineering-lab.github.io/)

AIと機械工学を組み合わせ、四足歩行ロボット、ドローンの音響定位、レーザ加工を研究しています。

## 公開ページ

| ファイル | 掲載内容 |
| --- | --- |
| [index.html](index.html) | 研究室紹介、3つの研究テーマ、紹介動画、AI研究室長「道真」、お知らせと配布物 |
| [research.html](research.html) | 研究の問い、実機・シミュレーション動画、学会原稿と研究紹介 |
| [members.html](members.html) | 佐藤 敦のプロフィールと略歴、道真、もーたろう |
| [publications.html](publications.html) | 研究業績とキーワード検索 |
| [students.html](students.html) | 卒業研究の例、研究室見学の相談 |
| [contact.html](contact.html) | お問い合わせフォーム、Web予約、メール、所在地 |
| [reception.html](reception.html) | 予約と相談の窓口 |

全7ページで日本語と英語を切り替えられます。論文情報は原表記を基本としています。言語設定はブラウザに保存します。業績の検索はブラウザ内で処理します。

## 確認と公開

ビルドは不要です。リポジトリ直下で次のコマンドを実行し、[ローカルプレビュー](http://localhost:8000/) を開きます。道真の配布ファイルの検証には、HTTPS または localhost 上での実行が必要です。

```sh
python -m http.server 8000 --bind 127.0.0.1
```

GitHub Pages は main のルートにある HTML と assets を使用します。「もーたろう」の既存配布先は移行前のリポジトリの Releases を引き続き利用します。公開後は GitHub Actions の Pages の結果を確認します。

## 更新箇所

- ページ本文と翻訳は各 HTML の本文、`data-ja`、`data-en` をそろえて編集します。ナビゲーションとフッターは各ページにあります。
- 共通スタイルは [assets/lab.css](assets/lab.css)、言語・メニュー・検索・動画の処理は [assets/lab.js](assets/lab.js) です。両ファイルを更新したら各 HTML の読み込み URL のバージョンも更新します。
- 連絡先・所在地・予約ページは [assets/config.js](assets/config.js) と各 HTML の初期表示を更新します。見学の相談には `contact.html?topic=visit#contact-form` を使います。
- 問い合わせの送信先とフォームの管理は [CONTACT_SETUP.md](CONTACT_SETUP.md) を参照してください。既存の送信処理は [assets/contact.js](assets/contact.js) です。外部送信を行わずに `node --test tests/contact.test.cjs` で確認できます。
- 研究業績は各分類の `article.record` を追加・更新します。原題と著者はそのままに、必要に応じて日英の関連語を `data-keywords` に追加します。分類別の件数も検索に合わせて更新されます。
- お知らせは `index.html` の `#news` 内で編集します。既存の配布リンクと記事の id は外部からの直接リンクにも使用します。道真の配布ファイルを更新する場合は、分割ファイル、ファイルサイズ、SHA-256、ファイル名を同時に見直してください。
- 写真、動画、3DCG、フォントの出典は [ASSET_NOTES.md](ASSET_NOTES.md) に記載しています。研究室紹介動画は再生操作があるまで読み込みを抑えています。
- トップでは初回の通信量を抑えるため、ページ内の文字に絞った `assets/fonts/noto-sans-jp-home.woff2` を使用しています。新しい文字を追加する場合はフォントの収録範囲も確認してください。

## 動画と道真の円環

- トップでは四足歩行ロボット、ドローン、レーザ加工を1本の無音動画で順番に紹介します。15.5秒（30fps、465コマ）で一巡し、機種が変わるときの追加読み込みはありません。レーザ加工から先頭に戻る位置でループします。映像部分にリンクや選択ボタンはありません。
- [assets/motion.js](assets/motion.js) で再生と一時停止を管理します。画面外に出たときと紹介動画の表示中は自動停止します。端末で動きを減らす設定が有効な場合は、先頭のフレームを表示します。研究室紹介と実験の記録は別途、通常の動画プレーヤーで視聴できます。
- [assets/michizane.js](assets/michizane.js) は道真 v1.6 の起動画面の円環を描画します。WebGL 2 が利用できない場合は同じ円環の MP4 に切り替わります。サイト上でマイクやカメラの権限、API キーは不要です。
- トップの動画は [assets/video](assets/video/) にあります。通常はPC・スマートフォンともに1620×1080の高画質版を選びます。HEVCに対応するブラウザでは `showcase-hevc.mp4`、H.264 では回線に応じて `showcase-hq.mp4` または `showcase.mp4` を使います。回線速度が不明でHEVCを使えない場合も、解像度はそのままに通信量を抑えた `showcase.mp4` を選びます。再生に失敗した場合は H.264 の別ファイルで再試行します。
- [index.html](index.html) の `start-showcase` で動画の読み込みと再生を開始します。回線情報が得られる場合は、速度に応じて同じ解像度の `showcase.mp4`、`showcase-mobile.mp4`（1152×768）、`showcase-lite.mp4`（768×512）を使います。データセーバーが有効な場合は軽量版を選びます。応答の遅れや画面の回転による再読み込みは行いません。
- 更新時は5本の長さと各場面のタイミングをそろえ、`showcase-preview.webp` を高画質版の先頭フレームから作成します。同じコマの追加で尺を延ばさず、場面ごとに先頭をキーフレームにします。変更したファイルの URL は先読み指定も含めて更新します。
- 各研究テーマの動画は1152×768と768×512の2種類です。素材の区分は [ASSET_NOTES.md](ASSET_NOTES.md) に記載しています。
