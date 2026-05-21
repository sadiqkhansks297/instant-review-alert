# Design harvest — open-design-shallow → SalesSig `--ss-*`

Sourced from `linear-app`, `aurora`, `editorial-serif`, `glassmorphism` themes.

## Tokens adopted

| Token | Value | Use |
|-------|-------|-----|
| `--ss-aurora-a` | `#f4f0ff` | Ambient wash |
| `--ss-aurora-b` | `rgba(124,58,237,0.12)` | Grape glow |
| `--ss-aurora-c` | `rgba(94,242,198,0.08)` | Accent drift (aurora mint, 5% opacity) |
| `--ss-blur-glass` | `blur(20px) saturate(160%)` | Auth card / trial pill |
| `--ss-elev-1` | `0 1px 0 rgba(20,12,40,.04), 0 8px 24px -12px rgba(91,33,182,.12)` | Cards |
| `--ss-elev-2` | `0 20px 50px -24px rgba(91,33,182,.22)` | Elevated panels |
| `--ss-elev-3` | `0 30px 80px -32px rgba(91,33,182,.28)` | Auth hero frame |
| `--ss-tracking-display` | `-0.035em` | Headlines (editorial-serif) |
| `--ss-radius-glass` | `1.25rem` | Glass cards |

## Motion primitives (ruflo remix)

- `ss-aurora` — landing has static gradients; auth/tool use **slow drift**
- `ss-stagger-rise` — tool lists; landing uses single `ss-feed-in`
- `ss-glow-pulse` — trial CTA; landing uses `ss-ping` on dots only
- `ss-counter-roll` — trial day digit; landing uses `ss-pop` on stats
- `ss-tilt-in` — auth form entry; landing uses plain fade
