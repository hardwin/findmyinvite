# Temple (`temple-film-v1`)

The Temple tracked-film template (`temple-film-v1`, collection `FMI ORIGINALS`) uses the shared `tracked-film-v1` compositor, editor and cloud export pipeline alongside `wedding-bells-v1` and `under-the-orange-tree-v1`. The soundtrack is locked to `temple-film-original` (the original 54.54 s audio extracted without re-encoding from the supplied reference reel).

Status: **public trial**. Ashok accepted the lettering on 11 Dec 2026 at 3:42 PM IST and asked at 4:19 PM IST to add Temple to the public catalogue and deploy. The catalogue poster is `poster-v2.jpg`, the closing bride-and-groom frame at about 49.8 s. The filename changed so phones do not keep the parents-board image cached at `poster-v1.jpg`. `release.approved` and `release.cloudVerified` are true. The proofs are the accepted local renders. A paid cloud export has not been run.

## Media

- **Source film**: 720 × 1280, 24 fps, 1,307 frames (54.458 s video, 54.541 s audio).
- **Clean plate (`plate-v1.mp4`)**: text-free 1,307-frame plate generated in 5 overlapping chunks with Higgsfield `flux_3_video_edit`, rescaled with Lanczos to 720 × 1280. Aerial and transition frames without lettering are the untouched original. The regenerated boards sit 0.1–0.8 px away from the original reel (up to 2.4 px on the ceremony board), so boards are tracked on the plate, never on the original lettering.
- **Fonts**: Great Vibes (`Script`), Crimson Pro Medium / SemiBold (`Serif`, `SerifBold`), Cabin Medium / SemiBold (`Sans`, `SansBold`), Noto Serif Malayalam fallback. Crimson Pro and Cabin have lining numerals, which dates and times on the boards need.
- **Visibility matte (`visibility-v1.mp4`)**: packed 1440 × 1280; the right half is the occlusion mask for pillars, garlands, lamps, flowers and people in front of the lettering.

## Tracking

The authoring spec is `scripts/tracking/temple-film-v1.json`, one scene per line.

1. **AllTracker** ([commit `e7553135`](https://github.com/aharley/alltracker/tree/e7553135e7b361590dbccd10e2b274b024f41cd6), checkpoint `ffd9ebcfb6d206d594b646999a150540f92c049cf9b2bf940facf7123f62aa1d`) gives a first fit on a 256 px wide crop. On its own this fit shakes by 1–2 px per frame.
2. **`scripts/stabilize-tracked-film.py`** measures every frame against the anchor at full resolution (masked ECC registration on locally normalised luminance; homography for the 7 boards, position and scale for the 3 floating titles) and smooths the path with a weighted Whittaker smoother. Stiffness drops where the camera whips or turns, and a jolt that shows on neighbouring frames is followed instead of rounded off. AllTracker stays as a faint prior where the board is mostly out of frame.
3. **`scripts/build-tracked-film-matte.py`** rebuilds the occlusion mask from the final track.

Spec keys beyond the quad, anchor and frame range:

| Key | Meaning |
| --- | --- |
| `show` | Frames that carry lettering. The solve may run wider. |
| `ignore` | Boxes in surface units left out of the registration. The ceremony board ignores the brass lamp, whose parallax pulled the plane by up to 5 px. |
| `band` | Register only a rim of this width on a plain panel. Not used by Temple. |
| `matte: "textured"` | Stricter occluder test for carved or patterned boards. |
| `matteEdges` | Frame ranges where a floating title passes behind a column. |

```
python scripts/stabilize-tracked-film.py scripts/tracking/temple-film-v1.json "$WORK" \
  --initial "$WORK/tracks-all.json" --output "$WORK/stab" \
  --surfaces public/assets/video-masters/temple-film-v1/surfaces-v1.json
python scripts/build-tracked-film-matte.py scripts/tracking/temple-film-v1.json "$WORK" \
  public/assets/video-masters/temple-film-v1/surfaces-v1.json "$WORK/vis"
```

`--resmooth` smooths again from the saved measurements; `--reuse` applies saved rows without solving. `$WORK` holds `plate/%04d.png` and `reference/%04d.png` (0-based frames).

### Measured result

Lettering against the board's own frame edges, both read back from the encoded 720 × 1280 export, hold frames of each board. Values are px: median deviation / 95th percentile.

| Board | Across, before | Across, now | Down, before | Down, now |
| --- | --- | --- | --- | --- |
| family | 0.26 / 0.82 | 0.10 / 0.26 | 0.14 / 0.53 | 0.10 / 0.21 |
| parents | 0.29 / 1.42 | 0.10 / 1.16 | 0.22 / 0.90 | 0.06 / 0.17 |
| ceremony | 0.48 / 0.99 | 0.10 / 0.50 | 0.20 / 0.67 | 0.06 / 0.18 |
| venue | 0.21 / 0.93 | 0.05 / 0.20 | 0.21 / 0.69 | 0.02 / 0.07 |
| reception | 0.56 / 2.15 | 0.09 / 0.39 | 0.23 / 0.67 | 0.05 / 0.16 |
| invited | 0.21 / 1.10 | 0.04 / 0.18 | 0.24 / 3.26 | 0.08 / 0.76 |
| closing | 0.23 / 0.79 | 0.09 / 0.22 | 0.27 / 0.72 | 0.13 / 0.55 |

Known limits:

- Parents: during the first 15 frames of the hold, while the camera is still arriving at about 10 px per frame, the left edge reads about 1 px off. It is a slow settle, not a shake.
- The three floating titles (opening, groom, bride) have no board to check against. Their path is the original lettering's own position and scale.
- The compositor has no motion blur. Sharp lettering on a blurred board strobes during whip pans, so every board fades in and out over 4–8 frames at the scene ends.

## Lettering layout

`surfaces-v1.json` lays each board out on the panel's true centre axis with even row spacing. Three shared `filmInk` options make this possible; they are opt-in and existing templates are unchanged:

- `metrics: "font"` sizes a line from the font's ascent and descent, not its own ink, so a line with descenders is the same size and sits on the same baseline as one without.
- `group` gives every field in the group the size of the tightest one (for example father and mother names, or date and time).
- `leading` sets the gap between wrapped lines.

Board lettering is flat colour. The diagonal highlight gradient is kept for the three script titles only. The ornate dividers of the original are replaced by plain hairline rules, because the plate no longer carries them.

## Editing & cloud export

- `shared/temple-film-video.mjs` defines the 10-step form (one step per scene plus Review & download), date/time formatters (`ordinalDate`, `twelveHour`), defaults, example values and locked soundtrack.
- `server/tracked-film-worker-overlay.mjs` generalizes the Wedding Bells sandbox overlay to all non-`wedding-bells-v1` `tracked-film-v1` designs so cloud exports copy `temple-film-v1` assets, `shared/temple-film-video.mjs` and the browser compositor bundle automatically.

The accepted cut ends the venue lettering at frame 850, as the pillar comes across the board. The venue scene window matches that cut.

## Still open

- Run a paid cloud export and replace the local proof hashes with that export.
- Physical iPhone and Instagram coverage is not verified.
