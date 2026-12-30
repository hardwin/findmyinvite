# Wedding-Jaya Mangalam

The permanent catalogue entry is `wedding-jaya-mangalam-v1` (FMI#0114). The public design page is [/templates?product=wedding-jaya-mangalam-v1&kind=video](https://findmyinvite.com/templates?product=wedding-jaya-mangalam-v1&kind=video). The editor is [/video-personalise?template=wedding-jaya-mangalam-v1](https://findmyinvite.com/video-personalise?template=wedding-jaya-mangalam-v1).

## Approved cut

The catalogue film is the original 31.2 second V27 file, 1080 × 1920 at 60 fps. Its SHA-256 is `0c0feb27481ef0419aa3de6c65f3d4e1c9d86b281a56c7545748cfe5ffce7735`. The poster uses frame 166. The audio is the exact AAC effects mix from that file. The design name is independent of the audio. The invitation source is locked at `wedding-jaya-mangalam-v27`, commit `1f97a85e78cba669fc0581a0e801e113172586f6` in the separate artwork project. Keep that project and uncompressed artwork outside the shop repository.

The storefront uses the standard video price and shared tax calculation. The form has seven scene steps, Photos and Review. The Photos step offers the included original artwork, DIY uploads for ₹99 extra and one-click AI personalisation for ₹399 extra, before GST. A direct link to the choices is [Photos](https://findmyinvite.com/video-personalise?template=wedding-jaya-mangalam-v1&section=photos). Its 25 fields include the introductory words, names, optional parents, ceremony, venue, lunch, date and closing message. Personal details start blank. The examples are for demonstrations and release checks. Type a date or time as it should appear, or supply an ISO date or 24-hour time for standard formatting. The date sits on the final card only.

## Motion and editing

This cut uses the tracked-film pipeline. The original option keeps the locked artwork. Both photo plans offer four independent portrait choices for the opening embrace, bride, groom and closing couple. The ceremony hands, venue, lunch, lighting, typography and sound stay as authored. Different lettering can affect spacing and line widths. It is rendered with the shared browser compositor and the same renderer in the export worker at 720 × 1280, 30 fps. All 936 frames have a text-free background. A separate visibility movie controls where the couple covers the opening lettering. The original Ballet and Bodoni Moda variable fonts are bundled with their licences.

The source animation already contains the camera track. The surface authoring script projects each line from that camera and the artwork depth, including the outgoing transition. To regenerate the plate, matte and surfaces, first build the approved external V27 project with its native extensions, camera file, petal samples and 936 unlettered frames. Run from the shop checkout with Python, FFmpeg and the source project's dependencies installed.

```sh
python3 scripts/tracking/wedding-jaya-mangalam.py "$V27" --plates "$V27/plates" --output "$CHECK_DIR"
```

For the portrait pass, run the following command using the same V27 project.

```sh
OPENBLAS_NUM_THREADS=1 python3 scripts/tracking/jaya-portrait-tracks.py "$V27" --output "$CHECK_DIR"
```

The personal film contains the background, foreground and transmittance in three adjacent panels. The tracked compositor projects each approved transparent portrait using a per-frame relief mesh. Foreground flowers and petals stay above the new artwork. The opening title is behind the new silhouettes. When only one subject changes, the original movie is used for all unaffected scenes. On crossover frames the adjoining original figure is drawn from its studio reference. The private cutouts belong to the invitation and must never go in the public assets. The worker checks the scene selection, owner, version, cutout hash and approval. The original plan requires no portrait downloads.

Compare new material in a scratch directory. If creative changes are approved, make a new revision to keep paid drafts reproducible. The two version-one manifests must stay identical. A test checks the asset digests, projected corners, editable fields, review frames, original soundtrack and standalone worker imports. Use the default example and the separate answers in `tests/fixtures/tracked-film-edits.mjs` to render both complete worker proofs. The release records both MP4 hashes. Avoid creating a paid order for a smoke test.

## Engagement compatibility

The live Meera & Arjun Engagement template, `film-engagement-v1` (FMI#0113), predates this release and was absent from the earlier GitHub main branch. Its original public preview files, six-scene manifest and editor assets are preserved separately. The four optional photo slots use the existing authored WebGL worker snapshot setting `VIDEO_ENGAGEMENT_PHOTOS_SNAPSHOT_ID`. Private render sources remain in the existing worker. Never copy them into the web build. The existing catalogue assignment provides Engagement audio separately from its silent public movie.
