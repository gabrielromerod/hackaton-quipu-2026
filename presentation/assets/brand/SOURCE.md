# Hackathon brand assets

Official assets of the Global Quipu Hackathon 2026, from the organizers' brand kit at
<https://hackatonquipu.com/brand> (`quipu-brand-kit.zip`, 2,415,192 bytes, downloaded 2026-11-28). The page offers
them to participants as "logos and resources of the hackathon"; the kit states no license, so use them only for this
event's deliverables.

| File                                                                              | Origin                                                             |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `quipu-logo.svg`, `quipu-symbol-black.svg`, `quipu-illustration.png`, `LEEME.txt` | Unchanged from the kit                                             |
| `quipu-logo.pdf`, `quipu-symbol-black.pdf`                                        | `rsvg-convert -f pdf` of the SVG of the same name (librsvg 2.62.3) |

Brand rules from `LEEME.txt` and the brand page: paper `#FFFFFF`, ink `#111111`, terracotta `#AA4935` for the symbol
only; IM Fell English for titles and text, UnifrakturMaguntia for short labels; do not stretch the logo. The LaTeX
sources follow them with two documented departures: titles use IM Fell English, but body text and numbers use EB
Garamond with lining figures, because IM Fell English only has old-style figures and its zero reads like the letter o.
Blackletter labels use `yfonts` (Fraktur) because UnifrakturMaguntia is not in TeX Live.
