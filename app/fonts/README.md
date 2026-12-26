# Fonts

Both fonts are licensed under the SIL Open Font License 1.1.

- `pretendard.woff2`: Pretendard Variable by Kil Hyung-jin (https://github.com/orioncactus/pretendard), subset to the characters the app uses.
- `sourceserif.woff2`: Source Serif 4 by Adobe (https://github.com/adobe-fonts/source-serif), Latin subset. License text: `LICENSE-SourceSerif4.txt`.

When new Korean text is added to the app or its data, run `python3 tools/subset_fonts.py` from the repository root so the Korean font covers it.
