# Design system: mhn

"Ember on slate": cool slate greys, one warm ember accent, Satoshi for text and Geist Mono for numbers. The specimen is `components.html`.

## Sources

| Tokens | Source |
|---|---|
| Colour: neutrals | Linear (round 1, v2 "Quiet console"): slate greys, light and dark. |
| Colour: accent and focus | Raycast (round 1, v4 "Console with ember"): ember `#c4461f` light (darkened from `#e0532d` for 4.5:1 with white text), `#ff6a3d` dark. Focus stays `#e0532d` light. |
| Colour: elements | Made for mhn: one hue per game element, tuned for each scheme. |
| Type: text | Satoshi 400, 500 and 700 (Fontshare, ITF Free Font Licence), self-hosted in `fonts/`. |
| Type: numbers | Geist Mono, variable (Vercel, SIL Open Font Licence), self-hosted in `fonts/`. |
| Type: labels | Uppercase with 0.05em tracking (round 1, v4). |
| Space and shape | Linear (round 1, v2 and v4): 8, 12 and 14px radii, a 4px-based spacing scale. Icon sizes, control heights, the pill and small radii, the focus ring width, the fast duration and the panel width were added as tokens in the audit. |
| Logo and assets | Icons and images from mhn.quest (personal use): `assets/eff/` elements, `assets/part/` armour slots, `assets/icon/` UI, `assets/monster/` monsters. The brand is the `icon/monster.png` mark beside the word "mhn" in Satoshi 700. |

## Rules

- **Accent:** ember marks the one main action on a screen, the top score and active states. Do not use it for decoration.
- **Elements:** the `--color-el-*` tokens are for element data only (chips, element values). They never carry UI state.
- **Numbers:** scores, counts, grade levels and zenny use `--font-num` (Geist Mono) with tabular figures, so columns line up.
- **Labels:** field labels, table headers and stat titles use `--text-xs`, uppercase, `--label-tracking`, in `--color-muted`.
- **White icons:** mhn.quest's armour, UI and box icons are white. Give each one `class="mono"`, which applies `--icon-mono-filter` and darkens it in light mode. Element and monster images are in colour and take no filter.
- **Surfaces:** the page sits on `--color-bg` with a soft accent glow (`--bg-image`). Cards use `--color-surface`, and wells inside a card use `--color-surface-2`. The sticky app bar uses `--color-surface-glass` with `--surface-blur`.
- **Motion:** transitions use `--duration-fast`, and every transition stops under `prefers-reduced-motion: reduce`.
- **Themes:** the site follows the device's colour scheme. `data-theme="light"` or `data-theme="dark"` on `<html>` forces one.
- **JavaScript:** none is needed for the look. The segmented control is CSS radio buttons. The specimen's script only lists the tokens and switches the theme.

## Change log

- 2026-12-30: Audit (ticket "Audit the page"). Light accent `#e0532d` → `#c4461f` and hover `#cc4622` → `#ad3c18`, and light fire element `#d9480f` → `#b33a0c`, for 4.5:1 text contrast. Added `--space-half`, `--icon-xs` to `--icon-2xl`, `--control-h`, `--control-h-sm`, `--control-h-xs`, `--radius-xs`, `--radius-pill`, `--focus-width`, `--duration-fast` and `--panel-width`, so the site CSS uses tokens for its sizes.

- 2026-12-30: Created. Round 1 showed four directions from Vercel/Geist, Linear and Raycast. The owner mixed v2 and v4. Round 2 showed the mix and two pushes, and the owner picked "Ember on slate". Rounds: `.wayfinder/mhn/variants/01-design-system/`.
