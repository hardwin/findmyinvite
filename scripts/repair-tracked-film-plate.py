"""Repair a generated clean plate against the original film. Never runs on an order.

A video model asked to remove lettering also drifts the picture darker from
frame to frame and leaves some frames uncleaned. Both show in the export: the
picture flickers where two generated chunks meet, and the original names stay
readable under the customer's. Four repairs, in this order:

  tone     every frame takes back the original's broad light and colour
  soften   an untouched original frame between generated ones is matched to them
  repaint  frames a scene lists under `repaint` get the lettering painted out
           from the clean anchor frame, lit like the frame itself
  wipe     boxes a scene lists under `wipe` lose faint leftover strokes where
           too little of the board is in frame to track it

    python scripts/repair-tracked-film-plate.py scripts/tracking/<id>.json "$WORK" "$WORK/stab" "$WORK/plate"

`$WORK/generated` holds the generated frames and `$WORK/reference` the original
ones (`%04d.png`, 0-based), `$WORK/stab/<scene>.json` the solved track of each
scene. Tracking and the matte then read the repaired `$WORK/plate`.

In the spec, `repaint` is a list of `[first, last]` or `[first, last, "clear"]`;
"clear" says nothing stands in front of the board on those frames. `wipe` is a
list of `[frame, [left, top, right, bottom]]` in picture pixels; keep each box
on the flat face of the board.
"""
import argparse
import json
from pathlib import Path

import cv2 as cv
import numpy as np

BLOCK = 40


def tone(plate, original):
    """Gain that returns the plate to the original's light, block by block.

    The median ignores what the two frames do not share: the lettering.
    """
    h, w = plate.shape[:2]
    ratio = (cv.GaussianBlur(original, (0, 0), 2)+4)/(cv.GaussianBlur(plate, (0, 0), 2)+4)
    rows, columns = h//BLOCK, w//BLOCK
    blocks = ratio[:rows*BLOCK, :columns*BLOCK].reshape(rows, BLOCK, columns, BLOCK, 3).transpose(0, 2, 1, 3, 4)
    grid = np.median(blocks.reshape(rows, columns, -1, 3), axis=2).astype(np.float32)
    grid = cv.GaussianBlur(np.clip(grid, .7, 1.6), (0, 0), .8, borderType=cv.BORDER_REPLICATE)
    return cv.GaussianBlur(cv.resize(grid, (w, h), interpolation=cv.INTER_LINEAR), (0, 0), BLOCK/3, borderType=cv.BORDER_REPLICATE)


def detail(image):
    return float(cv.Laplacian(cv.cvtColor(image, cv.COLOR_BGR2GRAY), cv.CV_32F).var())


def soften(image, target):
    """Blur just enough to carry the same amount of detail as the neighbours."""
    low, high = 0., 3.
    for _ in range(12):
        middle = (low+high)/2
        if detail(cv.GaussianBlur(image, (0, 0), middle)) > target:
            low = middle
        else:
            high = middle
    return cv.GaussianBlur(image, (0, 0), high)


def between(a, b):
    return cv.getPerspectiveTransform(np.float32(a), np.float32(b)).astype(np.float64)


def fill(shape, quad, value=255):
    mask = np.zeros(shape[:2], np.uint8)
    cv.fillConvexPoly(mask, np.int32(np.round(quad)), value)
    return mask


def repaint(frame, original, clean, lettered, anchor_quad, quad, clear):
    """Paint the lettering out of `frame` with the clean anchor, relit."""
    size = frame.shape[1::-1]
    matrix = between(anchor_quad, quad)
    warp = lambda image, flags=cv.INTER_CUBIC: cv.warpPerspective(image, matrix, size, flags=flags, borderMode=cv.BORDER_REPLICATE)
    board = fill(frame.shape, quad)
    ink = cv.GaussianBlur(np.abs(lettered-clean).max(2), (0, 0), 1.2) > 22
    ink = cv.bitwise_and(fill(clean.shape, anchor_quad), ink.astype(np.uint8)*255)
    # With nothing in front, paint wide: the lettering may be out of focus by now.
    reach = 31 if clear else 17
    ink = cv.bitwise_and(cv.dilate(warp(ink, cv.INTER_LINEAR), np.ones((reach, reach), np.uint8)), board)
    surface = warp(clean)
    front = np.zeros(frame.shape[:2], np.uint8)
    if not clear:
        # Whatever differs from the lettered board of the original stands in front of it.
        gap = cv.GaussianBlur(np.abs(original-warp(lettered)).max(2), (0, 0), 2.5)
        front = cv.dilate((gap > 34).astype(np.uint8)*255, np.ones((7, 7), np.uint8))
    # Light on the board now, read from the panel around the lettering.
    known = cv.bitwise_and(cv.erode(board, np.ones((9, 9), np.uint8)), cv.bitwise_not(cv.bitwise_or(cv.dilate(ink, np.ones((9, 9), np.uint8)), front))).astype(np.float32)/255
    ratio = (cv.GaussianBlur(frame, (0, 0), 2)+4)/(cv.GaussianBlur(surface, (0, 0), 2)+4)
    weight = cv.GaussianBlur(known, (0, 0), 14)
    light = cv.GaussianBlur(ratio*known[..., None], (0, 0), 14)/np.maximum(weight, 1e-4)[..., None]
    if known.sum() > 50:
        light[weight < .02] = np.median(ratio[known > 0], axis=0)
    else:
        light[:] = 1
    light = np.clip(light, .6, 1.6)
    cover = cv.GaussianBlur(cv.bitwise_and(ink, cv.bitwise_not(front)).astype(np.float32)/255, (0, 0), 2.5)[..., None]
    return frame*(1-cover)+np.clip(surface*light, 0, 255)*cover


def wipe(frame, box):
    """Strokes lighter than a flat board face: the local median has none."""
    left, top, right, bottom = box
    area = np.clip(np.round(frame), 0, 255).astype(np.uint8)
    flat = cv.medianBlur(area, 41)
    stroke = cv.cvtColor(area, cv.COLOR_BGR2GRAY).astype(np.int16)-cv.cvtColor(flat, cv.COLOR_BGR2GRAY) > 2
    inside = np.zeros(frame.shape[:2], np.uint8)
    inside[top:bottom, left:right] = 255
    cover = cv.bitwise_and(cv.dilate(stroke.astype(np.uint8)*255, np.ones((7, 7), np.uint8)), inside)
    cover = cv.GaussianBlur(cover.astype(np.float32)/255, (0, 0), 1.2)[..., None]
    return frame*(1-cover)+flat.astype(np.float32)*cover


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('spec', type=Path)
    parser.add_argument('root', type=Path)
    parser.add_argument('tracks', type=Path, help='Folder of solved <scene>.json rows')
    parser.add_argument('output', type=Path)
    parser.add_argument('--generated', default='generated', help='Folder of generated frames under the work folder')
    args = parser.parse_args()
    specs = json.loads(args.spec.read_text())
    read = lambda source, frame: cv.imread(str(args.root/source/f'{frame:04d}.png')).astype(np.float32)
    count = len(list((args.root/args.generated).glob('*.png')))
    args.output.mkdir(parents=True, exist_ok=True)

    write = lambda frame, image: cv.imwrite(str(args.output/f'{frame:04d}.png'), np.clip(np.round(image), 0, 255).astype(np.uint8))
    repaired = lambda frame: cv.imread(str(args.output/f'{frame:04d}.png')).astype(np.float32)

    untouched = []
    for frame in range(count):
        plate, original = read(args.generated, frame), read('reference', frame)
        if np.abs(plate-original).mean() < .6:
            untouched.append(frame)
            write(frame, original)
        else:
            write(frame, plate*tone(plate, original))

    for frame in untouched:
        near = [f for f in (frame-1, frame+1) if 0 <= f < count and f not in untouched]
        if len(near) == 2:
            write(frame, soften(repaired(frame), np.mean([detail(repaired(f).astype(np.uint8)) for f in near])))
            print('softened', frame, flush=True)

    for name, spec in specs.items():
        for frame, box in spec.get('wipe', []):
            write(frame, wipe(repaired(frame), box))
        if not spec.get('repaint'):
            continue
        rows = json.loads((args.tracks/(name+'.json')).read_text())[name]['keyframes']
        quads = {row['frame']: np.float64(row['corners']) for row in rows}
        anchor = spec['anchor']
        clean, lettered = repaired(anchor), read('reference', anchor)
        for first, last, *mode in spec['repaint']:
            for frame in range(first, last+1):
                write(frame, repaint(repaired(frame), read('reference', frame), clean, lettered, quads[anchor], quads[frame], 'clear' in mode))
            print('repainted', name, first, last, flush=True)
