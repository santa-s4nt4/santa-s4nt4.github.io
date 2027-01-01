Vendored from the official npm registry, with tarball SHA-512 integrity verified.

- Marked 18.1.3: https://github.com/markedjs/marked
- DOMPurify 3.4.17: https://github.com/cure53/DOMPurify
- [Prism 1.30.0](https://github.com/PrismJS/prism) for code blocks, under the [MIT license](prism/LICENSE). The local bundle concatenates the minified files from the `prismjs` package's `components/` directory in the order listed in its header.
- [Palt Typesetting 0.9.5](https://github.com/yamatoiizuka/palt-typesetting) uses the original browser JS and CSS from the `palt-typesetting` package's `bundle/` directory under the [MIT license](palt-typesetting/LICENSE).

Update the pinned versions and re-run the public article rendering checks when upgrading.

## Portfolio assets

- [Gen Interface JP 0.9.0](https://github.com/yamatoiizuka/gen-interface-jp) from the `gen-interface-jp` npm package. The regular 200 and 300 CSS files and their matching WOFF2 subsets are hosted in `fonts/` under the [SIL Open Font License](fonts/OFL.txt).
- [Noto Sans Mono 2.014](https://fonts.google.com/noto/specimen/Noto+Sans+Mono) for code blocks. The [Google Fonts CSS for weight 200](https://fonts.googleapis.com/css2?family=Noto+Sans+Mono:wght@200&display=swap) references seven WOFF2 subsets from Google Fonts v37. The [local stylesheet](fonts/noto-sans-mono/200.css) uses relative paths to those subsets, distributed under the [SIL Open Font License](fonts/noto-sans-mono/OFL.txt).
- [Material Symbols Sharp](icons/README.md) from Google Fonts, distributed under the [Apache License 2.0](icons/LICENSE).
