# Material Symbols Sharp

Google の [Material Symbols](https://developers.google.com/fonts/docs/material_symbols) を [Apache License 2.0](LICENSE) のもとで使用しています。SVG は Google Fonts 配信の原本です。

- 共通の設定は `FILL=0`、`GRAD=0`、`opsz=48` です。線の太さをそろえるため、Client Work の `work` は `wght=300`、ほかの4点は `wght=200` を使っています。
- 取得元は `https://fonts.gstatic.com/s/i/short-term/release/materialsymbolssharp/{name}/wght{weight}/48px.svg` です。`{name}` は各 SVG の拡張子を除いたファイル名、`{weight}` はウェイトの数値です。

サイトのファビコン、ホーム画面用アイコン、OGP 画像は `gesture.svg` のパスを白地に黒で描き、右端にサイトの青い点を重ねたものです。Playwright の Chromium をインストール後、リポジトリのルートで `npm run build:icons` を実行すると再生成できます。
