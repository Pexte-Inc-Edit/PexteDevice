# 自動アップデートの試作

まだ試作。配信には使っていない。

今までどおりの 1 つの html に入口（`loader.js`）を足す。開くと、すぐに手元の版で起動し、裏で新しい版を取ってブラウザー（IndexedDB）に保存する。次に開いた時から新しい版で起動する。ファイルを動かす作業はいらない。

## 守り
- 新しい版は、機種・番号・大きさ・sha256 の署名（ECDSA P-256）が合う時だけ使う。保存した物も、起動のたびに確かめる。
- 番号が古い物、ほかの機種の物は使わない。
- 新しい版が 2 回続けて起動しなければ、前の版に戻し、その番号は使わない。
- 秘密の鍵は html にもこのリポジトリにも入れない（試しの鍵は `prep.cjs` が毎回作り、保存しない）。

## 使い方（試し）
```
mkdir -p t
node prep.cjs 中身.html          # 試し用の設定と、良い版・悪い版を t/ に作る
python3 build.py t/v1.html "PextePhone 2011.html" t/cfg.json
node test.cjs $PWD/p1 off:1 v2:1 off:2
node test.cjs $PWD/p2 tamper:1 evil:1 old:1 model:1 off:1
node test.cjs $PWD/p1 broken:2 off:x off:x off:2   # 1行目の後、同じプロファイルで
```

## 署名
`sign.html` をパソコンで開いて使う（ネットには何も送らない）。秘密の鍵は本人だけが持つ。

## 本物の端末での試し
`mini.cjs` が小さいテストを作る。Update リポジトリの `auto-test/` に置いた版 2 を、版 1 が自動で取る。Chromium では、本物の GitHub から取って合格。

## 「後で」「インストール」の合図
入口は、後から自動では新しくならない。だから合図は初めから入れておく。
- `PexteAutoUpdate.state` … `none`／`downloading`／`ready`／`error`、`build` … 届いた版の番号
- `PexteAutoUpdate.manual()` … ダイアログを持つ版が、起動した時に毎回呼ぶ。呼ばない版では、次に開いた時に切りかわる
- `PexteAutoUpdate.install()` … 切りかえを許可する。`true` が返り、データの保存が終わってからページを読み直す

## まだの事
- 本物のスマホ（iPhone・Android）、Edge・Firefox・Safari
- 有料の機種の置き場所（公開の GitHub には置けない）
- `raw.githubusercontent.com` はページの中から読める。Releases の番地は CORS で読めない
