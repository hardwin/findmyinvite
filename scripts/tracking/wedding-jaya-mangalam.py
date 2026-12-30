"""Rebuild the tracked clean film from the owner-approved V27 animation.

Run sh make.sh in the V27 source package to populate plates/, blend.so and
petals.bin. Then from the web repository, with that Python environment, run

    python scripts/tracking/wedding-jaya-mangalam.py /path/to/v27

Use --plates /path/to/clean/cache when the 936 unlettered JPEGs have been
archived separately. The website and export worker need no Python at runtime.
"""
import argparse
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import cv2 as cv
import numpy as np


DEST = Path(__file__).resolve().parents[2] / 'public/assets/video-masters/wedding-jaya-mangalam-v1'
BINDINGS = {
    'cover': ['opening1', 'opening2'],
    'bride': ['brideLabel', 'bride', 'brideParentsHeading', 'brideParents'],
    'groom': ['groomLabel', 'groom', 'groomParentsHeading', 'groomParents'],
    'ceremony': ['ceremonyIntro', 'ceremonyHeading', 'weddingTime'],
    'venue': ['venueHeading', 'venueName', 'venueName2', 'venueCity', 'venueState'],
    'lunch': ['lunchIntro', 'lunchHeading', 'lunchTime'],
    'close': ['closingIntro', 'closingHeading', 'weddingDate', 'closingNote'],
}
ANCHORS = (83, 185, 310, 438, 575, 725, 879)
INITIALS = {1: [436, 265, 326, 70, 156], 2: [380, 262, 309, 62, 158]}
TIMES = {3: [.639, .68], 5: [.271, .715]}
WIDTH, HEIGHT, FPS, COUNT = 720, 1280, 30, 936
SCALE = WIDTH / 1080


def field_info(i, j, binding, text):
    face, w, h, x, y, start, duration, color, spacing, depth = stage.text_layout[i][j]
    start += stage.cuts[i]
    field = dict(binding=binding, box=[x, y, w, h], depth=depth, spacing=spacing,
                 font='Ballet' if face == 'Ballet' else 'Bodoni', color='#' + color,
                 inkStyle='edge' if 3 <= i <= 5 else 'soft', uppercase=text.isupper(),
                 write=[[start, 0], [start + duration, 1]], quads=[])
    if i in INITIALS and j == 1:
        field.update(kinetic='initial', initial=INITIALS[i])
    elif i in TIMES and j == 2:
        field.update(kinetic='time', time=TIMES[i])
    elif j == 1 or (i, j) == (4, 2):
        field.update(kinetic='display')
    else:
        field.update(kinetic='script' if face == 'Ballet' else 'serif')
    return field


def project(c, x, y, w, h, z, angle=0, yaw=0, tilt=0):
    # The source projection applies the art depth before the lens rotation.
    # Retain the plane itself so a replacement string uses identical motion.
    scale = 1 - z / stage.F
    origin = np.array([(x - 540) * scale, (y - 960) * scale, -z])
    centre = c.R @ (c.base + origin - c.eye)
    basis = c.R @ stage.rot(*map(math.radians, (tilt, yaw, angle)))
    uv = np.array([[-1, 1, 1, -1], [-1, -1, 1, 1]])
    p = c.K @ (centre[:, None] + basis[:, :2] @ (np.diag([w, h]) @ uv * scale / 2))
    if p[2].min() <= 0:
        raise ValueError(f'Behind camera at frame {c.frame}')
    return ((p[:2] / p[2]).T).round(3)


def write_surfaces(path):
    scenes, reference = [], {}
    for i, (name, bindings) in enumerate(BINDINGS.items()):
        start = stage.cuts[i]
        # The departing shot finishes defocusing while the next set assembles.
        # The incoming text is still unwritten during these eight frames.
        end = min(stage.cuts[i + 1] + 8, COUNT)
        values = stage.words[name]
        reference.update(zip(bindings, values, strict=True))
        fields = [field_info(i, j, key, values[j]) for j, key in enumerate(bindings)]
        keys = []
        scene = dict(id=name, start=start, end=end, size=[1080, 1920], inkSampling='area',
                     tracking=dict(anchor=ANCHORS[i], source='original camera', method='V27 projection'),
                     keyframes=keys, fields=fields)
        scenes.append(scene)
        for f in range(start, end):
            # Before a scene's first stroke the projector can be travelling
            # through the plane. Hold the first valid registration until then.
            c = stage.Camera(max(f, start + 8), WIDTH)
            if c.i == i:
                opacity = 1 - stage.smooth((c.q - .405) / .505)
                blur = 17 * stage.smooth((c.q - .23) / .61)
            else:
                opacity = stage.smooth((c.q - .048) / .555)
                blur = 14 * (1 - stage.smooth((c.q - .385) / .54))
            c.station(i, opacity, blur)
            points = project(c, 540, 960, 1080, 1920, fields[1]['depth'])
            keys.append(dict(frame=f, corners=points.tolist(), opacity=round(opacity, 5),
                             blur=round(blur * SCALE, 3)))
            for j, field in enumerate(fields):
                x, y, w, h = field['box']
                begin, finish = (k[0] for k in field['write'])
                lift = 12 * (1 - stage.smooth((f - begin) / (finish - begin)))
                # Reuse authored per-line launch rotations, settle and depth
                # from the camera queue without rasterising a sample letter.
                c.push(f'type{i}_{j}', x, y + lift, w, h, field['depth'])
                _, (_, x, y, w, h, z, _, _, angle, yaw, tilt, _) = c.queue.pop()
                quad = project(c, x, y, w, h, z, angle, yaw, tilt)
                field['quads'].append(quad.ravel().tolist())
    data = dict(version=1, fontFamily='JayaMangalam', reference=reference, scenes=scenes)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n')


def encoder(path, matte):
    # Both streams seek to the same frame, using a short GOP for editor scrubs.
    w = WIDTH * (2 if matte else 1)
    fmt = 'gray' if matte else 'bgr24'
    args = ['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-f', 'rawvideo',
            '-pix_fmt', fmt, '-s', f'{w}x{HEIGHT}', '-r', str(FPS), '-i', '-',
            '-an', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
            '-c:v', 'libx264', '-threads', '1' if matte else '3', '-preset', 'fast',
            '-crf', '14' if matte else '16', '-g', str(FPS), '-color_range', 'tv',
            '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709',
            '-movflags', '+faststart+write_colr', str(path)]
    return subprocess.Popen(args, stdin=subprocess.PIPE)


def write_movies(plates, folder):
    class CleanCamera(stage.Camera):
        def put(self, key, *args, **kwargs):
            # The cached pass precedes the title lighting. Keep the original
            # shade and glints, and intercept only the actual text sprites.
            if not key.startswith('type'):
                super().put(key, *args, **kwargs)

    packed = np.zeros((HEIGHT, 2 * WIDTH), np.uint8)
    with (
        encoder(folder / 'plate-v1.mp4', False) as background,
        encoder(folder / 'visibility-v1.mp4', True) as visibility,
    ):
        for f in range(COUNT):
            img = cv.imread(str(plates / f'{f:04d}.jpg'))
            if img is None or img.shape != (1920, 1080, 3):
                raise ValueError(f'Missing or invalid HD plate {f}')
            c = CleanCamera(f, 1080)
            c.o = cv.cvtColor(img, cv.COLOR_BGR2BGRA, dst=c.o)
            stage.typeset(c)
            clean = cv.resize(c.o, (WIDTH, HEIGHT), interpolation=cv.INTER_AREA)
            background.stdin.write(cv.cvtColor(clean, cv.COLOR_BGRA2BGR))
            # Recover the true silhouette from the projected relief mesh.
            # Only opening lettering is behind the people. Right channel is
            # inverse opacity. Left stays black on a fully clean master.
            if hasattr(c, 'hair'):
                x, y, alpha = c.hair
                h, w = alpha.shape
                matte = np.full((1920, 1080), 255, np.uint8)
                matte[y:y+h, x:x+w] = cv.subtract(255, alpha)
                packed[:, WIDTH:] = cv.resize(matte, (WIDTH, HEIGHT), interpolation=cv.INTER_AREA)
            else:
                packed[:, WIDTH:] = 255
            visibility.stdin.write(packed)
            if f % 90 == 0:
                print(f'{f}/{COUNT}', flush=True)
        for stream in [background, visibility]:
            stream.stdin.close()
            if stream.wait():
                raise RuntimeError('Clean film encoding failed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project', type=Path)
    parser.add_argument('--plates', type=Path)
    parser.add_argument('--output', default=DEST, type=Path)
    parser.add_argument('--surfaces-only', action='store_true')
    args = parser.parse_args()
    dest = args.output.resolve()
    dest.mkdir(exist_ok=True, parents=True)
    plates = (args.plates or args.project / 'plates').resolve()
    # The approved V27 renderer reads artwork relative to its own directory.
    sys.dont_write_bytecode = True
    os.chdir(args.project)
    sys.path.insert(0, str(Path.cwd()))
    import stage

    assert stage.cuts == [0, 128, 248, 368, 518, 653, 788, COUNT]
    with tempfile.TemporaryDirectory(dir=dest) as tmp:
        write_surfaces(Path(tmp) / 'surfaces-v1.json')
        if not args.surfaces_only:
            write_movies(plates, Path(tmp))
        for file in Path(tmp).iterdir():
            file.replace(dest / file.name)
