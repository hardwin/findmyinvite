# Lotus Courtyard · FMI#0112

Owner-approved revision 5 becomes `film-lotus-courtyard-v1`, immutable master 1.
The dedicated form edits bride/groom names, wedding date, time, venue and city.
Original illustrations cost ₹399 + GST (₹470.82). Guided ChatGPT and automatic
photo personalisation each add ₹99 + GST (₹587.64 total). Photo workflows reuse
the existing payment, private upload, review and retry infrastructure. One approved
couple layer is reused throughout the film; uploaded portraits are never public.

## Renderer and delivery

- Profile `courtyard-3d-v1`; 1080×1920, 30 fps, 469 frames (15.6333 seconds).
- Approved Three.js camera, geometry, type, palette, hair/pallu deformation,
  garlands, petal motion and temporal samples retained. Long wording fits its
  existing text bounds. Text remains dynamic, not baked into a base plate.
- Exact soundtrack excerpt is pinned by SHA-256; previews and downloads use it.
- 320/640/960 WebP posters plus desktop/mobile MP4 storefront previews.
- Snapshot `snap_h0FOFGIOmgItZmcQjxDZuPDU48i1` (2,333,779,974 bytes, no expiry)
  is dedicated to Lotus. Its source sandbox was cleared of test outputs and
  synthetic uploads. Restore checks use the actual production renderer entrypoint.
- Production/preview environment: `VIDEO_LOTUS_COURTYARD_SNAPSHOT_ID`.
- SQL migration `20261207194000_lotus_courtyard_template` applied. It adds the
  catalog identity and enforces Lotus totals without rewriting existing orders.

## Evidence

- TypeScript and production build passed.
- 90 catalog, payment and access checks passed; 16 focused photo, music, search
  and catalog checks passed. Gateway capture and AI provider responses are simulated.
- Full default cloud export: `0a246dac6fe3392fa92ae00d38d438c5005270064301241ac5f37ee4411bbea8`.
- Full text-personalised export: `efdc7cde1d56c09765e774805583d4a88b2d080c589386bf49399f5c7710cdfe`.
- Full uploaded-layer cloud export: `ec389012961fec2b14290ea5fd05c3c23bd4347904510781a8c9dd2949446980`.
- All three exports decode successfully. Six original/rebuilt sample frames had
  mean channel difference below 1/255; not a bit-identical claim.
- Built form checked at desktop and 390×844: field updates, validation, local draft,
  both ₹99 choices, sign-in gating, expanded preview playback and completed frame.
- 640-pixel poster: 144,362 bytes. Heavy scene renderer loads only in personalisation.
- Live checks found an intermittent video API cold-start timeout. Public catalog
  and form handlers now load separately from private photo/render workflows;
  a fresh-process regression prevents Sharp, Sandbox and generation imports on
  the public path. All 68 targeted API, payment, visibility and sharing checks passed.
- The production details page, both previews, music, all four form steps and
  full 469-frame interactive playback were verified on the public domain.
- Fresh paid AI-generation service run, real Razorpay charge and physical iPhone/
  Instagram tests were not completed. The browser was signed out; the provider
  credential remains in its production runtime. No broad env download was used.

Creative sources, comparison captures and full QA exports remain outside the
repository. Scratch utilities are under ignored `work/`.

## Rollback

Remove only `film-lotus-courtyard-v1` from `PUBLIC_VIDEO_IDS` and redeploy to hide
new discovery while retaining saved orders, version 1 assets and snapshot support.
Do not remove immutable assets or the snapshot after customers save/purchase.
The pre-release production baseline was `61534599684a3721d147599940e86c972d3c83ab`;
its Anbil customer-likeness fix is preserved by this release.
