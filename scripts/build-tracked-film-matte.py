"""Build a tracked film's visibility matte from its tracked surfaces. Never runs on an order.

White lets lettering show. Black hides it behind whatever passes in front of
the surface: a pillar, a garland, a person. Run it again whenever the tracked
keyframes change, because the matte is cut in picture space along those rows.

A board is compared with its own anchor frame, carried to each frame by the
track. `"matte": "textured"` in the tracking spec keeps soft light moving over
a dark board from hiding the lettering. A floating title has no surface to
compare, so `"matteEdges": [[first, last], ...]` names the frames where a dark
column wipes across it. On a board the same key hides every column the
crossing pillar reaches, also where its carving happens to match the board.

    python scripts/build-tracked-film-matte.py scripts/tracking/<id>.json "$WORK" \
      public/assets/video-masters/<id>/surfaces-v1.json "$WORK/matte"
    ffmpeg -framerate 24 -i "$WORK/matte/%04d.png" -vf pad=2*iw:ih:iw:0:black \
      -c:v libx264 -crf 18 -preset slow -pix_fmt yuv420p -movflags +faststart visibility-v1.mp4
"""
import argparse
import json
from pathlib import Path

import cv2 as cv
import numpy as np


def polygon(shape, quad):
    mask = np.zeros(shape, np.uint8)
    cv.fillConvexPoly(mask, np.int32(np.round(quad)), 255)
    return mask


def board_occluders(picture, anchor, anchor_quad, quad, textured, wipe=False):
    lab = cv.cvtColor(picture, cv.COLOR_BGR2LAB).astype(np.float32)
    size = picture.shape[1::-1]
    expected = cv.warpPerspective(anchor, cv.getPerspectiveTransform(anchor_quad, quad), size)
    inside = polygon(picture.shape[:2], quad) > 0
    light = np.abs(lab[:, :, 0]-expected[:, :, 0])
    colour = np.hypot(lab[:, :, 1]-expected[:, :, 1], lab[:, :, 2]-expected[:, :, 2])
    if textured:
        gray = cv.cvtColor(picture, cv.COLOR_BGR2GRAY)
        edges = cv.GaussianBlur(np.hypot(cv.Sobel(gray, cv.CV_32F, 1, 0, ksize=3), cv.Sobel(gray, cv.CV_32F, 0, 1, ksize=3)), (15, 15), 0)
        hidden = inside & ((light > 42) | (colour > 22)) & (edges > 18)
    else:
        hidden = inside & ((light > 38) | (colour > 20))
    hidden = cv.morphologyEx(hidden.astype(np.uint8)*255, cv.MORPH_OPEN, np.ones((5, 5), np.uint8))
    hidden = cv.morphologyEx(hidden, cv.MORPH_CLOSE, np.ones((17, 17), np.uint8))
    count, labels, stats, _ = cv.connectedComponentsWithStats(hidden)
    kept = np.zeros_like(hidden)
    for index in range(1, count):
        # A fleck of light is soft all over; a pillar, a lamp or a hand has a hard edge.
        if stats[index, cv.CC_STAT_AREA] > 240 and (not textured or np.quantile(edges[labels == index], .9) > 100):
            kept[labels == index] = 255
    if wipe:
        # A pillar crossing the board is darker than the board it covers.
        # Its carving often matches the board, so an edge is the wrong signal,
        # and filling every column between two edges hides the lettering
        # that is still in the clear.
        difference = np.where(inside, lab[:, :, 0]-expected[:, :, 0], np.nan)
        darker = np.nan_to_num(np.nanmedian(difference, axis=0), nan=0) < -18
        band = cv.morphologyEx(darker.astype(np.uint8)[None]*255, cv.MORPH_CLOSE, np.ones((1, 17), np.uint8))
        band = cv.morphologyEx(band, cv.MORPH_OPEN, np.ones((1, 13), np.uint8))[0]
        kept = np.zeros_like(hidden)
        kept[:, band > 0] = 255
        kept[~inside] = 0
    return cv.GaussianBlur(kept, (7, 7), 0)


def column_occluders(picture, lettered, quad):
    inside = polygon(picture.shape[:2], quad)
    ink = cv.GaussianBlur(np.linalg.norm(lettered.astype(np.float32)-picture.astype(np.float32), axis=2), (5, 5), 0)
    top, bottom = max(0, int(quad[:, 1].min())), min(picture.shape[0], int(quad[:, 1].max()))
    lettering = ink[top:bottom].max(0) if bottom > top else np.zeros(picture.shape[1])
    dark = cv.cvtColor(picture, cv.COLOR_BGR2GRAY)[200:900].mean(0)
    columns = ((dark < 100) & (lettering < 45)).astype(np.uint8)[None]*255
    columns = cv.morphologyEx(columns, cv.MORPH_CLOSE, np.ones((1, 25), np.uint8))
    columns = cv.morphologyEx(columns, cv.MORPH_OPEN, np.ones((1, 15), np.uint8))[0]
    hidden = np.zeros(picture.shape[:2], np.uint8)
    hidden[:, columns > 0] = 255
    return cv.GaussianBlur(hidden & inside, (9, 9), 0)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('spec', type=Path)
    parser.add_argument('root', type=Path, help='Folder holding plate/%04d.png and reference/%04d.png')
    parser.add_argument('surfaces', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    specs = json.loads(args.spec.read_text())
    surfaces = json.loads(args.surfaces.read_text())
    args.output.mkdir(parents=True, exist_ok=True)

    def plate(frame):
        return cv.imread(str(args.root/'plate'/f'{frame:04d}.png'))
    rows, anchors, last = {}, {}, 0
    for scene in surfaces['scenes']:
        spec = specs[scene['id']]
        quads = {k['frame']: np.float32(k['corners']) for k in scene['keyframes']}
        if spec['kind'] == 'board':
            anchors[scene['id']] = (cv.cvtColor(plate(spec['anchor']), cv.COLOR_BGR2LAB).astype(np.float32), quads[spec['anchor']])
        for frame, quad in quads.items():
            rows.setdefault(frame, []).append((scene['id'], spec, quad))
        last = max(last, scene['end'])
    height, width = plate(0).shape[:2]
    for frame in range(last):
        matte = np.full((height, width), 255, np.uint8)
        if frame in rows:
            picture = plate(frame)
            for name, spec, quad in rows[frame]:
                wiped = any(first <= frame <= final for first, final in spec.get('matteEdges', []))
                if spec['kind'] == 'board':
                    hidden = board_occluders(picture, *anchors[name], quad, spec.get('matte') == 'textured', wiped)
                elif wiped:
                    hidden = column_occluders(picture, cv.imread(str(args.root/'reference'/f'{frame:04d}.png')), quad)
                else:
                    continue
                matte = np.minimum(matte, 255-hidden)
        cv.imwrite(str(args.output/f'{frame:04d}.png'), matte)
