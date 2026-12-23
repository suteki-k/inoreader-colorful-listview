# Inoreader Colorful Listview

Inoreaderの記事リストを、フィードソースごとに自動で色分けするユーザースクリプト。

## 特徴

- 記事の行に付いているフィードの番号（`data-suid` 属性）からハッシュ値を計算し、フィードごとに一貫した色を割り当てる。フィード名を変えても色は変わらず、同名の別フィードは別の色になる
- 背景色を上書きせず半透明の色を重ねる方式のため、Aqua / Light / Sepia / Dark のどのテーマでも文字のコントラストを損なわない
- Inoreader側の既読・選択中のハイライトもそのまま機能する
- 開いて本文を読んでいる記事と、読込中の仮の行は塗らない
- 未読の記事はフィード名を太字にする
- 追加された行だけを処理する。1行あたりの処理は属性を1つ読んで変数を1つ書くだけで、スタイルシートは1枚のまま増えない
- 特別な権限を使わない（`@grant none`）

## インストール

[Violentmonkey](https://violentmonkey.github.io/) や [Tampermonkey](https://www.tampermonkey.net/) などのユーザースクリプトマネージャーを導入した上で、`inoreader-colorful-listview.user.js` を読み込む。

## 設定

スクリプト冒頭の定数で色味を調整できる。

| 定数 | 既定値 | 内容 |
| --- | --- | --- |
| `TINT` | `0.18` | 通常時の着色の濃さ (0-1) |
| `TINT_HOVER` | `0.32` | ホバー時の着色の濃さ (0-1) |
| `SAT_MIN` | `35` | 彩度の下限 (%) |
| `SAT_RANGE` | `40` | 彩度の振れ幅 (%) |

## 版

- `inoreader-colorful-listview.user.js` — 2.0.0。現行のInoreaderに合わせて書き直した版
- `inoreader-colorful-listview-v1.user.js` — 1.1.0。フィード名から色を決めていた旧版（更新なし）

2.0.0 は色の決め方が変わったため、1.x とは各フィードの色が変わる。動作確認はリスト表示で行っている。

## 由来

[yamalight/feedly-colorful-list-view](https://github.com/yamalight/feedly-colorful-list-view) の「フィードソースをハッシュから色分けする」というアイデアにインスパイアされた、Inoreader向けの独立した再実装。対象サイトが異なるため、DOM構造・ハッシュアルゴリズム・スタイル適用方式はいずれも別実装。

## License

[MIT + NO CLAUDE License (MITNC-1.0)](LICENSE) (`LicenseRef-MITNC-1.0`)
