"""Stabilise tracked-film lettering after the AllTracker fit. Never runs on an order.

AllTracker runs on a downscaled crop, so its per-frame fit carries a pixel or
two of independent noise. Lettering that follows it shakes against the picture.
This step measures every frame against the anchor at full resolution with a
masked ECC registration on locally normalised luminance, then removes the
remaining frame-to-frame noise without rounding off real changes of speed.

Boards are registered on the clean plate as a plane. Floating titles are
registered on the original lettering and kept upright: position and scale only.

    python scripts/stabilize-tracked-film.py scripts/tracking/<id>.json "$WORK" \
      --initial "$WORK/tracks.json" --surfaces public/assets/video-masters/<id>/surfaces-v1.json
"""
import argparse
import json
from pathlib import Path

import cv2 as cv
import numpy as np
from scipy.sparse import diags, eye
from scipy.sparse.linalg import spsolve

cv.setNumThreads(4)
SQUARE = np.float64([[0, 0], [1, 0], [1, 1], [0, 1]])


def project(points, matrix):
    return cv.perspectiveTransform(np.float64(points)[None], matrix)[0]


def between(a, b):
    return cv.getPerspectiveTransform(np.float32(a), np.float32(b)).astype(np.float64)


def normalise(gray, radius=7.0):
    # Compare structure, not exposure. Moving light must not pull the plane.
    g = gray.astype(np.float32)
    mean = cv.GaussianBlur(g, (0, 0), radius)
    spread = np.sqrt(np.maximum(cv.GaussianBlur((g-mean)**2, (0, 0), radius), 0))
    return (g-mean)/(spread+6)


def smooth(values, weights, stiffness, order=3, trusted=None):
    """Weighted Whittaker smoother. `stiffness` may vary by frame."""
    n = len(values)
    if n <= order+1:
        return np.array(values, float)
    rows = [np.ones(n-order)*c for c in np.poly1d([1, -1])**order]
    difference = diags(rows[::-1], range(order+1), shape=(n-order, n))
    stiff = np.broadcast_to(np.asarray(stiffness, float), (n,))
    scaled = diags(np.sqrt(stiff[order//2:order//2+n-order])) @ difference
    penalty = scaled.T @ scaled + 1e-9*eye(n)
    out = np.empty(values.shape, float)
    for column in range(values.shape[1]):
        w = weights.copy()
        for _ in range(3):
            fit = spsolve((diags(w)+penalty).tocsc(), w*values[:, column])
            # Down-weight an isolated bad measurement instead of bending the path.
            # A faint prior is expected to be proportionally further away.
            residual = np.abs(fit-values[:, column])
            scale = max(.04, 1.4826*np.median(residual[weights > .5*weights.max()]))
            w = weights/(1+(residual*np.sqrt(np.clip(weights/weights.max(), 1e-6, 1))/(4*scale))**2)
            if trusted is not None:
                w[trusted] = weights[trusted]
        out[:, column] = fit
    return out


def stabilise(values, weights, spec):
    """Smooth hard where the picture drifts, lightly where it turns or whips."""
    rough = smooth(values, weights, 30.)
    position = rough.reshape(len(rough), -1, 2)
    speed = np.linalg.norm(np.gradient(position.mean(1), axis=0), axis=1)
    turn = np.zeros(len(rough))
    turn[1:-1] = np.linalg.norm(np.diff(position, 2, axis=0), axis=2).max(1)
    turn = np.maximum.reduce([turn, np.roll(turn, 1), np.roll(turn, -1)])
    stiffness = spec.get('stiffness', 300.)/(1+(speed/spec.get('fast', 3.))**3+(turn/spec.get('turn', .25))**4)
    loosest = spec.get('minStiffness', .5)
    stiffness = np.maximum(stiffness, loosest)
    fit = smooth(values, weights, stiffness)
    # A bad measurement stands alone. A jolt of the camera (the first frames of
    # a whip) shows as the same residual on neighbouring frames: follow those.
    residual = np.where((weights > .5*weights.max())[:, None], values-fit, 0)
    size = np.sqrt((residual**2).mean(1)*2)
    alike = np.zeros(len(fit), bool)
    for step in (1, -1):
        other = np.roll(residual, step, axis=0)
        other[0 if step == 1 else -1] = 0
        alike |= (residual*other).sum(1) > .6*np.linalg.norm(residual, axis=1)*np.linalg.norm(other, axis=1)+1e-9
    jolt = alike & (size > spec.get('jolt', .35))
    if not jolt.any():
        return fit
    near = np.convolve(jolt, np.ones(3), 'same') > 0
    return smooth(values, weights, np.where(near, loosest, stiffness), trusted=near)


def jitter(corners):
    return float(np.sqrt((np.diff(corners, 2, axis=0)**2).sum(-1).mean())) if len(corners) > 2 else 0.


class Plane:
    def __init__(self, root, spec):
        self.root, self.spec = root, spec
        self.board = spec['kind'] == 'board'
        self.quad = np.float64(spec['quad'])
        w, h = spec['size']
        rim = spec.get('rim', 12 if self.board else 6)
        face = between(SQUARE*[w, h], self.quad)
        outer = project(SQUARE*[w+2*rim, h+2*rim]-rim, face)
        self.origin = np.floor(outer.min(0)).astype(int)-12
        self.shape = tuple(int(v) for v in (np.ceil(outer.max(0)).astype(int)+12-self.origin)[::-1])
        self.shift = np.float64([[1, 0, self.origin[0]], [0, 1, self.origin[1]], [0, 0, 1]])
        anchor = self.gray(spec['anchor'])
        self.template = normalise(self.crop(anchor, np.eye(3)))
        self.region = np.zeros(self.shape, np.uint8)
        cv.fillConvexPoly(self.region, np.int32(np.round(outer-self.origin)), 255)
        if not self.board:
            # The clean plate differs from the reference only where lettering is.
            clean = self.crop(self.gray(spec['anchor'], 'plate'), np.eye(3)).astype(np.int16)
            ink = np.abs(self.crop(anchor, np.eye(3)).astype(np.int16)-clean) > spec.get('inkContrast', 34)
            ink = cv.morphologyEx(ink.astype(np.uint8)*255, cv.MORPH_OPEN, np.ones((2, 2), np.uint8))
            self.region = cv.bitwise_and(self.region, cv.dilate(ink, np.ones((7, 7), np.uint8)))
        if spec.get('band'):
            # A plain panel under moving light: measure its frame, not its face.
            band = spec['band']
            cv.fillConvexPoly(self.region, np.int32(np.round(project(SQUARE*[w-2*band, h-2*band]+band, face)-self.origin)), 0)
        for x, y, r, b in spec.get('ignore', []):
            cv.fillConvexPoly(self.region, np.int32(np.round(project([[x, y], [r, y], [r, b], [x, b]], face)-self.origin)), 0)
        self.area = cv.countNonZero(self.region)

    def gray(self, frame, source=None):
        image = cv.imread(str(self.root/(source or self.spec['source'])/f'{frame:04d}.png'), cv.IMREAD_GRAYSCALE)
        if image is None:
            raise FileNotFoundError(f'Missing frame {frame}')
        return image

    def crop(self, image, matrix, flags=cv.INTER_LINEAR):
        # `matrix` maps anchor pixels to this frame.
        return cv.warpPerspective(image, matrix @ self.shift, self.shape[::-1], flags=flags | cv.WARP_INVERSE_MAP)

    def register(self, image, matrix):
        aligned = self.crop(image, matrix, cv.INTER_CUBIC)
        inside = self.crop(np.full(image.shape, 255, np.uint8), matrix, cv.INTER_NEAREST)
        mask = cv.bitwise_and(self.region, cv.erode(inside, np.ones((5, 5), np.uint8)))
        picture = normalise(aligned)
        update, score = np.eye(3, dtype=np.float32), 0.
        motion = cv.MOTION_HOMOGRAPHY if self.board else cv.MOTION_AFFINE

        def measure(start, blur):
            try:
                value, warp = cv.findTransformECC(self.template, picture, start.copy() if self.board else start[:2].copy(), motion,
                                                  (cv.TERM_CRITERIA_EPS | cv.TERM_CRITERIA_COUNT, 80, 1e-6), mask, blur)
            except cv.error:
                return None
            return float(value), (np.vstack([warp, [0, 0, 1]]).astype(np.float32) if warp.shape[0] == 2 else warp)
        for attempt in range(3):
            if cv.countNonZero(mask) < .1*self.area:
                break
            fit = measure(update, 5)
            if fit is None and not score:
                # A blurred whip frame first needs a coarser comparison.
                coarse = measure(update, 15)
                fit = coarse and (measure(coarse[1], 5) or coarse)
            if fit:
                score, update = fit
            elif score:
                break
            # With no fit yet, a pillar or a person may be crossing the board:
            # mask it under the starting guess and measure again.
            if attempt == 2:
                break
            # Remove whatever is in front (pillars, garlands, people, moving
            # light, lettering not yet written) and measure the rest again.
            settled = cv.warpPerspective(picture, update, self.shape[::-1], flags=cv.INTER_LINEAR | cv.WARP_INVERSE_MAP)
            error = cv.GaussianBlur(np.abs(settled-self.template), (0, 0), 4)
            foreign = cv.dilate((error > .75).astype(np.uint8)*255, np.ones((9, 9), np.uint8))
            foreign = cv.warpPerspective(foreign, update, self.shape[::-1], flags=cv.INTER_NEAREST)
            mask = cv.bitwise_and(mask, cv.bitwise_not(foreign))
        if not score:
            return None
        result = matrix @ self.shift @ update.astype(np.float64) @ np.linalg.inv(self.shift)
        corners = project(self.quad, result)
        edges = np.linalg.norm(np.roll(corners, 1, 0)-corners, axis=1)/np.linalg.norm(np.roll(self.quad, 1, 0)-self.quad, axis=1)
        if not cv.isContourConvex(np.float32(corners)) or edges.min() < .4 or edges.max() > 2.5:
            return None
        return result, float(score), cv.countNonZero(mask)/self.area

    def solve(self, initial):
        spec = self.spec
        frames = list(range(spec['start'], spec['end']+1))
        found = {spec['anchor']: (np.eye(3), 1., 1.)}
        for step in (1, -1):
            frame, lost = spec['anchor']+step, 0
            # `reckoned` carries the motion across a few unmeasurable frames.
            reckoned = {spec['anchor']: np.eye(3)}
            while spec['start'] <= frame <= spec['end'] and lost < 8:
                image = self.gray(frame)
                guesses = []
                if frame-2*step in reckoned:
                    last, before = (project(self.quad, reckoned[f]) for f in (frame-step, frame-2*step))
                    guesses.append(between(self.quad, 2*last-before))
                guesses.append(reckoned[frame-step])
                if frame in initial:
                    guesses.append(between(self.quad, initial[frame]))
                best = None
                for guess in guesses:
                    fit = self.register(image, guess)
                    if fit and (best is None or fit[1]*min(1, fit[2]/.5) > best[1]*min(1, best[2]/.5)):
                        best = fit
                    if best and best[1] > .88 and best[2] > .7:
                        break
                if best and best[1] > .5:
                    found[frame], reckoned[frame], lost = best, best[0], 0
                else:
                    reckoned[frame], lost = guesses[0], lost+1
                frame += step
        measured = np.full((len(frames), 4, 2), np.nan)
        weight = np.zeros(len(frames))
        report = {}
        for i, frame in enumerate(frames):
            if frame in found:
                matrix, score, visible = found[frame]
                measured[i] = project(self.quad, matrix)
                weight[i] = np.clip((score-spec.get('minScore', .6))/.25, 0, 1)**2*np.clip((visible-.3)/.4, 0, 1)**2
                report[frame] = dict(score=round(score, 3), visible=round(visible, 2))
        return frames, measured, weight, report

    def verify(self, frames, corners, count=14, half=10, search=5):
        """Holdout check: board details must stay put under the final track."""
        strength = cv.cornerMinEigenVal(self.template, 5)
        strength[cv.erode(self.region, np.ones((2*half+9, 2*half+9), np.uint8)) == 0] = 0
        points = []
        for _ in range(count):
            _, value, _, (x, y) = cv.minMaxLoc(strength)
            if value <= 0:
                break
            points.append((x, y))
            cv.circle(strength, (x, y), 4*half, 0, -1)
        rows = []
        for frame, quad in zip(frames, corners):
            picture = normalise(self.crop(self.gray(frame), between(self.quad, quad), cv.INTER_CUBIC))
            offsets = []
            for x, y in points:
                area = picture[y-half-search:y+half+search+1, x-half-search:x+half+search+1]
                values = cv.matchTemplate(area, self.template[y-half:y+half+1, x-half:x+half+1], cv.TM_CCOEFF_NORMED)
                _, score, _, (u, v) = cv.minMaxLoc(values)
                if score < .8 or not (0 < u < 2*search and 0 < v < 2*search):
                    continue
                dx = .5*(values[v, u-1]-values[v, u+1])/(values[v, u-1]-2*values[v, u]+values[v, u+1])
                dy = .5*(values[v-1, u]-values[v+1, u])/(values[v-1, u]-2*values[v, u]+values[v+1, u])
                offsets.append([u+dx-search, v+dy-search])
            rows.append(np.median(offsets, axis=0) if len(offsets) >= 4 else [np.nan, np.nan])
        return np.array(rows)


def run(root, name, spec, initial, solved=None):
    plane = Plane(root, spec)
    if solved:
        # Smooth again from the registration already measured.
        frames = [f for f, _ in solved['measured']]
        measured = np.array([m for _, m in solved['measured']], float)
        measured[(measured == -1).all((1, 2))] = np.nan
        weight = np.array([solved['diagnostics'].get(str(f), {}).get('weight', 0.) for f in frames])
        report = {f: {k: v for k, v in solved['diagnostics'][str(f)].items() if k in ('score', 'visible')} for f in frames if 'score' in solved['diagnostics'].get(str(f), {})}
    else:
        frames, measured, weight, report = plane.solve(initial)
    count = len(frames)
    # AllTracker stays as a faint prior where the full-resolution measurement
    # is weak: a board sliver at the frame edge or behind a pillar.
    prior = np.array([initial.get(f, np.full((4, 2), np.nan)) for f in frames], float)
    has_prior = np.isfinite(prior).all((1, 2))
    faint = np.where(has_prior, spec.get('prior', .004), 0)
    seen = weight > 0
    blend = np.where(seen[:, None, None], np.nan_to_num(measured)*weight[:, None, None], 0)+np.nan_to_num(prior)*faint[:, None, None]
    total = weight+faint
    if (total <= 0).any():
        index = np.arange(count)
        for column in blend.reshape(count, 8).T:
            column[total <= 0] = np.interp(index[total <= 0], index[total > 0], (column/np.maximum(total, 1e-12))[total > 0])
        blend[total <= 0] *= 1e-6
        total = np.maximum(total, 1e-6)
    target = blend/total[:, None, None]
    if not plane.board:
        # Camera motion cannot rotate or shear a floating title.
        size = plane.quad[2]-plane.quad[0]

        def upright(rows):
            width = (np.linalg.norm(rows[:, 1]-rows[:, 0], axis=1)+np.linalg.norm(rows[:, 2]-rows[:, 3], axis=1))/2
            height = (np.linalg.norm(rows[:, 3]-rows[:, 0], axis=1)+np.linalg.norm(rows[:, 2]-rows[:, 1], axis=1))/2
            scale = np.sqrt(width*height/(size[0]*size[1]))
            return rows.mean(1)[:, None, :]+(SQUARE-.5)[None]*size*scale[:, None, None]
        target = upright(target)
        measured = np.where(seen[:, None, None], target, np.nan)
    corners = stabilise(target.reshape(count, 8), total, spec).reshape(count, 4, 2)
    if not plane.board:
        corners = upright(corners)
    good = weight > .5
    offset = np.linalg.norm(corners-measured, axis=2)[good]
    scores = [r['score'] for r in report.values()]
    summary = dict(frames=count, confident=int(good.sum()), medianScore=round(float(np.median(scores)), 3),
                   initialJitter=round(jitter(prior[has_prior]), 3), stabilisedJitter=round(jitter(corners), 3),
                   medianOffset=round(float(np.median(offset)), 3), p95Offset=round(float(np.quantile(offset, .95)), 3),
                   maxOffset=round(float(offset.max()), 3))
    if plane.board:
        drift = plane.verify(frames, corners)
        steady = good & np.isfinite(drift).all(1)
        step = np.linalg.norm(np.diff(drift, axis=0), axis=1)[steady[1:] & steady[:-1]]
        summary.update(holdoutFrames=int(steady.sum()), holdoutMedian=round(float(np.median(np.linalg.norm(drift[steady], axis=1))), 3),
                       holdoutP95=round(float(np.quantile(np.linalg.norm(drift[steady], axis=1), .95)), 3),
                       holdoutStepP95=round(float(np.quantile(step, .95)), 3), holdoutStepMax=round(float(step.max()), 3))
        for frame, value in zip(frames, drift):
            report.setdefault(frame, {})['holdout'] = None if np.isnan(value).any() else value.round(3).tolist()
    for frame, value in zip(frames, weight):
        report.setdefault(frame, {})['weight'] = round(float(value), 3)
    return dict(summary=summary, diagnostics={str(k): v for k, v in report.items()},
                measured=[[f, np.nan_to_num(m, nan=-1).round(3).tolist()] for f, m in zip(frames, measured)],
                keyframes=[dict(frame=int(f), corners=c.round(3).tolist()) for f, c in zip(frames, corners)])


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('spec', type=Path)
    parser.add_argument('root', type=Path)
    parser.add_argument('scenes', nargs='*')
    parser.add_argument('--initial', type=Path, required=True, help='AllTracker fit: {scene: {keyframes: [{frame, corners}]}}')
    parser.add_argument('--surfaces', type=Path, help='Update these scene keyframes in place')
    parser.add_argument('--output', type=Path, help='Folder for per-scene rows and diagnostics')
    parser.add_argument('--reuse', action='store_true', help='Apply rows already solved into --output')
    parser.add_argument('--resmooth', action='store_true', help='Smooth again from the measurements saved in --output')
    args = parser.parse_args()
    specs = json.loads(args.spec.read_text())
    tracked = json.loads(args.initial.read_text())
    for name, spec in specs.items():
        if args.scenes and name not in args.scenes:
            continue
        solved = args.output/(name+'.json') if args.output and args.reuse else None
        prior = {k['frame']: np.float64(k['corners']) for k in tracked[name]['keyframes']}
        if solved and solved.exists():
            result = json.loads(solved.read_text())[name]
        elif args.resmooth:
            result = run(args.root, name, spec, prior, json.loads((args.output/(name+'.json')).read_text())[name])
        else:
            result = run(args.root, name, spec, prior)
        print(name, result['summary'], flush=True)
        if args.output and not (solved and solved.exists()):
            args.output.mkdir(parents=True, exist_ok=True)
            (args.output/(name+'.json')).write_text(json.dumps({name: result}))
        if args.surfaces:
            # Re-read so that scenes solved in parallel do not overwrite each other.
            surfaces = json.loads(args.surfaces.read_text())
            scene = next(s for s in surfaces['scenes'] if s['id'] == name)
            # `show` names the frames that carry lettering; the solve may run wider.
            first, final = spec.get('show') or (scene['keyframes'][0]['frame'], scene['keyframes'][-1]['frame'])
            scene['keyframes'] = [k for k in result['keyframes'] if first <= k['frame'] <= final]
            scene['tracking'] = dict(anchor=spec['anchor'], source=spec['source'], method='AllTracker + ECC registration',
                                     tracker='alltracker', commit='e7553135e7b361590dbccd10e2b274b024f41cd6')
            args.surfaces.write_text(json.dumps(surfaces, separators=(',', ':')))
