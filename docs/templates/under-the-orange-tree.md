# Under the Orange Tree

The design is public at `/video-personalise?template=under-the-orange-tree-v1`. Storefront cards show the Christmas price and **Use Template**. The soundtrack is **Perfect**; it is locked on every form-step preview, shop preview and customer export. Silence is not offered. The approved silent Genjutsu plate has 1,125 frames at 30 fps and a resolution of 720 × 1280. Its SHA-256 is `f0a697646d61ea1b03b911ef35029959bf6d13028e12e984b43cf9f0438632d1`. The matte controls lettering visibility behind foreground objects. All frames use the unpatched background. Perfect is muxed after video encoding without a second fade or loop. Cloud export still uses `VIDEO_TRACKED_SNAPSHOT_ID`. At launch the personalise API copies this film’s plate, fonts, surfaces and compositor into that Wedding Bells snapshot so Review & download can finish.

## Editing and playback

The versioned definition in `shared/under-the-orange-tree-video.mjs` owns the form, display formats and locked original soundtrack. All 23 displayed values come from the form. The suggested wording, including “Married” and both lines of “The Reception”, can be overwritten. Clearing either board’s optional first line leaves just its main title. The save-the-date and reception date and time lines accept any wording. A real calendar date or clock time is still shown in the card’s usual style. Any other words are shown as typed. Leaving the optional save-the-date time empty leaves that line off the card. Personal details start empty. The sample answers are for visual checks. The tracked-film registry supplies the same formatter and revision to the editor and renderer. The script, dates, venue details and ornaments use independent frame-based reveals. The renderer measures the new glyphs for each field and applies the scene's common plane. Live playback uses the presented video's timestamp when available. Export uses the same coordinates by zero-based frame index.

Orchard Brush is a modified version of the bundled Dancing Script 700 with drawn swash capitals and looped lowercase glyphs. The original OFL is included alongside the renamed font. The flat reference movie contains no editable font or animation data. Rebuild the font with FontTools and Brotli using `python scripts/tracking/orchard-brush.py /tmp/OrchardBrush-Bold.woff2`.

## Offline motion authoring

[AllTracker](https://github.com/aharley/alltracker/tree/e7553135e7b361590dbccd10e2b274b024f41cd6) ran locally with the full [checkpoint](https://huggingface.co/aharley/alltracker/tree/main), SHA-256 `ffd9ebcfb6d206d594b646999a150540f92c049cf9b2bf940facf7123f62aa1d`. Both directions used four iterations and 16-frame windows. For CPU execution on PyTorch 2.9.1, the two unconditional tensor transfers in the upstream `get_fmaps` use `.to(next(self.parameters()).device)` instead of `.cuda()`. The checkpoint was loaded strictly. Model weights, source frames and dense flow stay outside the website.

- The venue and reception polygons use the clean plate. OpenCV fits a homography to confidence-filtered correspondences and uses a similarity estimate when only a sliver of a board is visible. The venue entrance uses reviewed axis constraints through the foreground crossing. The cross and heart are excluded from point sampling.
- Floating titles use the original lettered film to measure the lettering's own movement. The fit discards scale and rotation, locks reading holds and rejects the early false match on the groom. The renderer extends the terminal pose where the clean plate runs four frames longer than the reference.
- Repeated pictures share a transformation. The covered 160 venue frames contain 111 distinct poses. The 140 reception frames contain 103. Editing a field requires no inference.

Put the checkout under `$MODEL/vendor/alltracker` and the weights at `$MODEL/alltracker.pth`. Use zero-based, full-size PNGs in `$WORK/plate/%04d.png` and `$WORK/reference/%04d.png`. The spec records crops, anchors, review constraints, source and frame ranges. With NumPy, SciPy, OpenCV, PyTorch, torchvision and einops installed, run the following from the repository root.

```sh
python scripts/fit-tracked-film.py scripts/tracking/under-the-orange-tree-v1.json "$WORK" \
  --infer "$MODEL" --surfaces public/assets/video-masters/under-the-orange-tree-v1/surfaces-v1.json
```

Omit `--infer` to reuse the dense output. The script writes per-scene diagnostics and `surfaces-calibrated.json` under the working directory. Check the new coordinates visually before pinning the surface checksum in a versioned manifest.

## First AllTracker review

The local review folder is `work/under-the-orange-tree/`. The grid comparison centres both renders using the same observed divider from the clean plate. Only clear matches with correlation of at least 0.80 count towards the comparison. These are local landmark measurements in source pixels. They do not certify every board edge or occluded frame.

| Board | Samples | Previous median | Revised median | Previous 95th percentile | Revised 95th percentile |
| --- | ---: | ---: | ---: | ---: | ---: |
| Venue | 113 | 1.91 | 1.05 | 13.71 | 2.18 |
| Reception | 117 | 0.50 | 0.67 | 3.73 | 1.68 |

## Reception correction for review 3

The first fit moved the lettering during several near-still board poses. The updated reception track uses `scripts/board_registration.py` to refine the AllTracker fit with seven local patches and three measurements across the inside rim. The heart is held out. Each patch in the design spec gives the reference centre, two half-sizes and horizontal and vertical weights. The correction applies to the entire plane. Seven near-repeat transitions retain measured Lucas–Kanade translation with fixed shape. In the renderer, `inkSampling: "area"` averages four premultiplied samples per pixel to reduce flicker on thin strokes. The other scenes retain their previous sampling and coordinates.

The reception-only clip and the two complete examples have filenames ending in `v3.mp4`. The half-speed comparison uses the previous AllTracker render on the left. Diagnostics are in `work/under-the-orange-tree/authoring/reception-v3/`. The table shows peak frame-to-frame change in the encoded lettering's position relative to the board in source pixels, measured on the same clear pairs in both exports. The initial R uses horizontal displacement from the inner rim. The other lines use two-axis displacement relative to the heart. These checks exclude poor correlations and partially written venue lines.

| Anna and Alex | Matched frame pairs | Previous peak | Corrected peak |
| --- | ---: | ---: | ---: |
| Heading | 133 | 8.63 | 0.98 |
| Date | 104 | 4.74 | 0.58 |
| Time | 104 | 4.74 | 0.67 |
| Venue | 78 | 4.69 | 0.75 |
| Address | 78 | 4.71 | 0.99 |

The largest measured change in the alternate example was 1.04 pixels on the address line.

The mobile browser check in `tests/browser-tracked-film.mjs` uses the local development server and `VIDEO_CHROMIUM_PATH`. It exercises the eight steps, live name changes, draft recovery, review, playback and pause. The contract tests in `tests/server-video-tracked-films.mjs` also load earlier Wedding Bells masters.
