# Eden Dolev — Design System (MASTER)

Built with the **ui-ux-pro-max** skill data (product rows *Marketing Agency* / *Portfolio/Personal*, style rows *Vibrant & Block-based* and *Motion-Driven*, landing patterns *Feature-Rich Showcase* + *Storytelling*). Then adapted, at the owner's request, to the BarBike look: a dark site with a neon green glow.

## Direction
- **Pattern:** Storytelling + Feature-Rich: Hero → services marquee → numbers → services → work → CTA → process → about → testimonials → FAQ → contact. The WhatsApp CTA repeats in the header, hero, mid-page band, FAQ, contact and the floating button.
- **Must-haves from the skill:** portfolio up front ("hidden work" is an anti-pattern) and result metrics.
- **Style:** dark, block-based cards with 1px lines. Neon green is used for actions and highlights, with a glow (box-shadow / text-shadow).
- **Project pages** (`/work/<slug>/`): the header and footer keep Eden's brand. The content is themed from the live site (`data/case-studies/<slug>.json → theme`): its colors, fonts, heading weight and corner radius.

## Tokens
| Token | Value | Use |
|---|---|---|
| `--bg` | `#07080A` | Page background |
| `--surface` / `--surface-2` | `#111418` / `#181C22` | Cards, inputs |
| `--line` | `#262B33` | Borders |
| `--text` | `#F3F6EF` | Text (≈18:1) |
| `--muted` | `#A9B0A6` | Secondary text (≈8.5:1) |
| `--neon` | `#C4FF3D` | CTAs, highlights, glow. Text on it is `--neon-ink` `#0A1000` |
| `--glow` | 3-layer neon shadow | Primary buttons, photo frame, FAB |

## Typography
Rubik 600/700/800 for headings and **Google Sans** 400–700 (with Hebrew) for body and UI. The owner asked for this in place of Heebo. Base size 16px, line height 1.65, fluid headings with `clamp()`.

## Rules applied (skill priority order)
1. Accessibility: AA contrast, focus rings, skip link, labelled icon buttons, accessibility menu and statement (ת"י 5568).
2. Touch: targets ≥ 44px.
3. Performance: static HTML, responsive WebP (sharp), lazy-load below the fold, reserved image ratios, no framework.
4. Layout: mobile-first, RTL logical properties, no horizontal scroll.
5. Motion: 200–600ms reveals and glow hovers. All turned off under `prefers-reduced-motion` and the "stop animations" toggle.
