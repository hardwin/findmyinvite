"""Author the optional portrait layer for the locked Wedding-Jaya Mangalam V27 cut.

Run OPENBLAS_NUM_THREADS=1 python3 scripts/tracking/jaya-portrait-tracks.py /path/to/v27
on Linux with the original renderer and native extensions from the artwork project.
Frames without people continue to use the unmodified standard master. For a changed
shot composite foreground + transmission * (background overlaid by the portraits).
"""
import argparse
import json
import math
import multiprocessing as mp
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

import cv2 as cv
import numpy as np

ASSETS = Path(__file__).resolve().parents[2] / 'public/assets'
MASTER = 'video-masters/wedding-jaya-mangalam-v1'
REFERENCES = 'video-scenes/jaya-mangalam-v1/assets'
ROLES = dict(portrait='cover', bride='bride', groom='groom', final='close')
W, H, FRAMES = 720, 1280, 936
COLS, ROWS = 10, 12
SCALE = W / 1080


def pose(c, key, x, y, width, depth, op, blur, angle, yaw, tilt):
    """Forward-project the same relief used by Camera.put and its native ray tracer."""
    h, w = movie.art[key].shape[:2]
    height = width * h / w
    k = 1 - depth / movie.F
    center = c.R @ (c.base + [(x - 540) * k, (y - 960) * k, -depth] - c.eye)
    if center[2] < 70:
        return
    factor = movie.F * k / center[2]
    if factor > 6:
        return
    opacity = c.alpha * op * movie.smooth((center[2] - 110) / 260)
    if c.station_id == c.i + 1:
        opacity *= 1 - movie.smooth((factor - 1.38) / 1.87)
    if opacity < .009:
        return
    basis = c.R @ movie.rot(*map(math.radians, (tilt, yaw, angle)))
    yy, xx = np.mgrid[0:1:complex(0, ROWS + 1), 0:1:complex(0, COLS + 1)]
    z = np.zeros_like(xx)
    defocus = math.hypot(blur, c.focus)
    if defocus < 6 and factor < 3:
        strength = (1 - movie.smooth((defocus - 2) / 4)) * (1 - movie.smooth(factor - 2))
        z = cv.remap(movie.heights[key], np.float32(xx * (w - 1)),
                     np.float32(yy * (h - 1)), cv.INTER_LINEAR) * (movie.thickness[key] * strength)
    xyz = np.array([(xx - .5) * width, (yy - .5) * height, z]).reshape(3, -1)
    xyz = c.K @ (center[:, None] + k * (basis @ xyz))
    if xyz[2].min() <= 0:
        return
    uv = (xyz[:2] / xyz[2]).T
    return dict(xy=uv.round(2).ravel().tolist(), opacity=round(opacity, 5), blur=round(defocus * SCALE, 3))


def install():
    """Capture the set up to the subject, then render the foreground over black and white."""
    global movie, Capture
    import camera
    import stage
    movie = stage
    composite = camera.comp
    bloom = stage.sunlight.bloom

    class Capture(stage.Camera):
        latest = None

        def __init__(self, *a):
            super().__init__(*a)
            Capture.latest = self
            self.before = self.white = None
            self.tracks = {}
            self.hair = (0, 0, np.zeros((0, 0), np.uint8))

        def put(self, key, x, y, w, h=0, depth=0, op=1, blur=0, angle=0, yaw=0, tilt=0, aux=None):
            if key.startswith('type'):
                return
            if key not in ROLES:
                return super().put(key, x, y, w, h, depth, op, blur, angle, yaw, tilt, aux)
            registration = pose(self, key, x, y, w, depth, op, blur, angle, yaw, tilt)
            if not registration:
                return
            self.tracks[ROLES[key]] = registration
            if self.before is None:
                self.before = self.o
                self.o = np.zeros_like(self.before)
                self.white = np.full_like(self.before, 255)

    def dual_pass(target, *a):
        c = Capture.latest
        composite(target, *a)
        if c.white is not None:
            composite(c.white.ctypes.data + (target - c.o.ctypes.data), *a)

    def diffusion(c, original):
        if c.white is None:
            bloom(c, original)
            return
        b, f, w = [cv.resize(p, (W // 9, round(H / 9)), interpolation=cv.INTER_AREA)
                   for p in (c.before, c.o, c.white)]
        flat = cv.add(f, cv.multiply(b, cv.subtract(w, f), scale=1 / 255))
        old = c.o
        bloom(c, flat)
        c.white = cv.add(c.white, cv.subtract(c.o, old))

    camera.comp = dual_pass
    stage.sunlight.bloom = diffusion
    stage.Camera = Capture


def render(frame):
    movie.expose(frame, W)
    c = Capture.latest
    if not c.tracks:
        return None, {}
    transmission = cv.subtract(c.white, c.o)
    packed = cv.hconcat([cv.cvtColor(p, cv.COLOR_BGRA2BGR) for p in (c.before, c.o, transmission)])
    return packed.tobytes(), c.tracks


def references(directory):
    directory.mkdir(exist_ok=True, parents=True)
    for key, slot in ROLES.items():
        p = movie.art[key].copy()
        a = np.maximum(1, p[:, :, 3:4]).astype(np.float32)
        p[:, :, :3] = np.clip(np.rint(np.float32(p[:, :, :3]) * (255 / a)), 0, 255).astype(np.uint8)
        assert cv.imwrite(str(directory / f'ref-{slot}.webp'), p, [cv.IMWRITE_WEBP_QUALITY, 97])


def export(directory, workers):
    tracks = {role: dict(slot=role, start=None, frames=[], behindTitle=role == 'cover',
                         reference=f'/assets/{REFERENCES}/ref-{role}.webp') for role in ROLES.values()}
    args = ['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'bgr24',
            '-s', f'{W*3}x{H}', '-r', '30', '-i', '-', '-an', '-filter_threads', '1',
            '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
            '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-crf', '15',
            '-g', '30', '-color_range', 'tv', '-colorspace', 'bt709', '-color_trc', 'bt709',
            '-color_primaries', 'bt709', '-movflags', '+faststart+write_colr', str(directory / 'personal-v1.mp4')]
    start = time.monotonic()
    blank = bytes(W * H * 9)
    with mp.get_context('fork').Pool(workers) as pool, subprocess.Popen(args, stdin=subprocess.PIPE) as encoder:
        # Bounded queues keep the largest possible backlog below 100 MB.
        for first in range(0, FRAMES, workers * 4):
            batch = range(first, min(FRAMES, first + workers * 4))
            jobs = {f: pool.apply_async(render, (f,)) for f in batch if f < 384 or f >= 772}
            for f in batch:
                frame, subjects = jobs[f].get() if f in jobs else (None, {})
                encoder.stdin.write(frame or blank)
                for slot, rec in subjects.items():
                    data = tracks[slot]
                    if data['start'] is None:
                        data['start'] = f
                    assert f == data['start'] + len(data['frames'])
                    data['frames'].append(rec)
                if f % 30 == 0:
                    print(f, round(time.monotonic() - start, 1), flush=True)
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError('Portrait film encoding failed')
    for slot, entry in tracks.items():
        print(slot, entry['start'], len(entry['frames']))
        assert len(entry['frames']) >= 120
    meta = dict(width=W, height=H, columns=COLS, rows=ROWS, slots=list(tracks.values()))
    (directory / 'portraits-v1.json').write_text(json.dumps(meta, allow_nan=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project', type=Path)
    parser.add_argument('--output', default=ASSETS, type=Path)
    parser.add_argument('--workers', default=3, type=int)
    opts = parser.parse_args()
    assets = opts.output.resolve()
    sys.dont_write_bytecode = True
    os.chdir(opts.project)
    sys.path.insert(0, str(Path.cwd()))
    install()
    assert movie.cuts == [0, 128, 248, 368, 518, 653, 788, FRAMES]
    master = assets / MASTER
    master.mkdir(exist_ok=True, parents=True)
    references(assets / REFERENCES)
    with tempfile.TemporaryDirectory(dir=master) as tmp:
        export(Path(tmp), opts.workers)
        for file in Path(tmp).iterdir():
            file.replace(master / file.name)
