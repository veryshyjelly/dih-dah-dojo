# Dojo font assets

Unmodified WOFF2 assets from the official
[Monaspace v1.400 release](https://github.com/githubnext/monaspace/tree/v1.400/fonts/Web%20Fonts).
The bundled [OFL.txt](OFL.txt) covers the assets and lists the reserved names.
No subsetting, font modification, Nerd Font glyphs or external runtime font service
is used. Local filenames identify the version; Neon retains its existing URL.

| Local asset | Official cut | Bytes | Role |
| --- | --- | ---: | --- |
| MonaspaceNeon.woff2 | Neon Var | 510832 | Everyday UI, instruments, and literal practice data |
| MonaspaceArgonVar-v1.400.woff2 | Argon Var | 540384 | Headings, overlines, and card labels |
| MonaspaceXenon-Regular-v1.400.woff2 | Xenon Regular | 216032 | Explanatory prose |
| MonaspaceRadon-Medium-v1.400.woff2 | Radon Medium | 232700 | Brief coaching accents |

SHA-256 checksums:

```text
6569968f448ae856ab5b57dff1f13b109b220ca8e3f664169e135fcb5c4f0721  MonaspaceNeon.woff2
ad0ad84cb65ab56ea82b3098800403aeec1bbc445ba24da0dc87f439b3883db6  MonaspaceArgonVar-v1.400.woff2
eb34d971e2bf956230ba2e5bd621af7310d4c739057ae7df7b8a38ca95b03cf6  MonaspaceXenon-Regular-v1.400.woff2
ad90529a273267d72c4e1fb9e6feed33073a7b79c301466488a0abbc39c57e3c  MonaspaceRadon-Medium-v1.400.woff2
```

Variable cuts originate in `Variable Web Fonts/Monaspace FAMILY/Monaspace FAMILY Var.woff2`;
static cuts in `Static Web Fonts/Monaspace FAMILY/MonaspaceFAMILY-WEIGHT.woff2`.
The four bundled faces total 1,499,948 bytes.
Only the existing Neon face is preloaded; CSS requests other roles when used.
The static accent cuts have explicit weights and no synthetic bold or italic.

## Studio display type

`DM-Sans-5.3.1.woff2` is the unmodified Latin variable normal-weight file from
[Fontsource DM Sans 5.3.1](https://cdn.jsdelivr.net/npm/@fontsource-variable/dm-sans@5.3.1/files/dm-sans-latin-wght-normal.woff2),
licensed under [SIL OFL 1.1](DM-Sans-OFL.txt). The shell, home and launchers
use it for display text, not for literal responses or Morse instrumentation.

SHA-256: `9fea608a947e67020c33cad9a6fe3d60c54119dfb8cff87768a8117a15ed7543`.
