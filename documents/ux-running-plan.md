# Public UX from two months of running

Source of truth: [Video Funnel Dashboard](https://app.notion.com/p/433a6c9140de81369de2c639261f5735) (11 Dec 2026 IST snapshot) plus HQ v3. Signed-in saved drafts only. Anonymous visits are not in these numbers. Do not change prices off this snapshot.

## Chart · 83 latest saved journeys

| Template | Editor | Details / review | Photos | Checkout not paid | Paid |
| --- | ---: | ---: | ---: | ---: | ---: |
| Wedding Bells | 3 | 8 | 0 | 3 | **18** |
| Anbil Avan | 0 | 5 | **18** | 5 | 9 |
| Maapla | 0 | 4 | 0 | 2 | 1 |
| Temple Wedding | 0 | 2 | 1 | 0 | 1 |
| Lotus Courtyard | 0 | 0 | 0 | 1 | 0 |
| Under the Orange Tree | 0 | 1 | 0 | 0 | 0 |
| Wedding Walk | 0 | 1 | 0 | 0 | 0 |
| **All** | 3 | **21** | 19 | **11** | **29** |

Dashboard totals: 83 drafts · 40 checkout issued · 29 captured. 43 never issued checkout. 11 issued and did not capture.

## How to read it

Wedding Bells has `photoSlots: []`. It never shows a Photos step. It is the converting shape: Details/review → Pay. 18 paid, 0 at Photos.

Anbil Avan has character photo slots. 18 of 37 latest drafts sit at Photos. HQ already dated that pile: **16 of 18 last saved before 3 Dec**, before the photo-plan flow. 17 had no plan, 1 had Original. That old pile is not a map of today’s Photos step. Do not rebuild Photos from it. Do make Anbil able to reach Pay the way Wedding Bells does: original film, no photo gate.

The live gaps HQ named:

1. **Editor → checkout (43).** Combined Details/review (21) plus the stale Photos pile (19) plus 3 editor-only. Check Original → Review on a phone. DIY/one-click still goes sign-in → same draft.
2. **Checkout → capture (11 of 40).** Order issued, not paid. This snapshot does not say why. Do not blame GST or Razorpay from it.

## What the UI must do

Copy the Wedding Bells converting path onto every video that still has Photos:

1. Home leads with invitation videos. No trending searches, category rail, or website masonry on `/`. Videos are a Pinterest grid (two columns on the phone, every film, no View more). Video/Website switch sits under the carousel, above Invitation Videos, on phone and desktop.
2. Instagram landing is the exact product (`share=card-v1`): watch, price on the page, **Fill in your details**.
3. Unpaid drafts default to **original film**. Linear Next skips Photos while original is selected. Photos stays a tab for upgrades.
4. On Review the primary button is always **Pay ₹** or **Create my video**, never “Confirm details”. The tick still gates the charge; tapping Pay with no tick focuses the tick.
5. Spoken buttons stay HQ: Fill in your details · Continue editing · Pay ₹ · Create my video · Copy download link.

## Not this slice

- No price change.
- No ChungDoi / Instamart clone.
- No substitute design on an exact Reel.
- No guess at the 11 unpaid Razorpay orders.
- No guest-pay rewrite (these 83 rows are already signed-in accounts).
