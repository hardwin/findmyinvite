"""Offline AllTracker -> tracked-film keyframes. Never runs on an order.

Each scene declares a clean board polygon or an ink region in the reference.
Authoring inputs are the zero-based frames and both track-temple-board.py NPZs.
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

import cv2 as cv
import numpy as np
from scipy.ndimage import gaussian_filter1d

CHECKPOINT = 'ffd9ebcfb6d206d594b646999a150540f92c049cf9b2bf940facf7123f62aa1d'
cv.setNumThreads(2)


def project(points, matrix):
    return cv.perspectiveTransform(np.float32(points)[None], matrix)[0]


def sample_mask(spec, image):
    mask = np.zeros(image.shape[:2], np.uint8)
    if 'polygon' in spec:
        cv.fillConvexPoly(mask, np.int32(spec['polygon']), 255)
        x, y, r, b = spec['holdout']
        mask[y-5:b+5, x-5:r+5] = 0
    else:
        x, y, r, b = spec['ink']
        blue, green, red = cv.split(image[y:b, x:r].astype(np.int16))
        mask[y:b, x:r] = (red-green > 83) & (red-blue > 48) & (green < 110) & (blue >= green-14)
    step = 4 if 'polygon' in spec else 2
    y, x = np.nonzero(mask[::step, ::step])
    return np.float32(np.column_stack((x, y))*step)


def correspondences(folder, spec, points):
    for direction, end, sign in [('backward', spec['start'], -1), ('forward', spec['end'], 1)]:
        proof = json.loads((folder/(direction+'-provenance.json')).read_text())
        if proof['checkpointSha256'] != CHECKPOINT or proof['iterations'] != 4:
            raise ValueError('Unverified AllTracker output')
        with np.load(folder/(direction+'.npz')) as data:
            frames, crop, size = data['frames'], data['crop'], data['size']
            if list(frames) != list(range(spec['anchor'], end+sign, sign)) or list(crop) != spec['crop'] or size[0] != spec['width']:
                raise ValueError('Frame or crop mismatch for '+folder.name)
            scale = np.float32(size / (crop[2:]-crop[:2]))
            sample = np.float32((points-crop[:2]+.5)*scale-.5)[:, None, :]
            flow, scores = data['flows'], data['visconf']
            for idx, frame in enumerate(frames):
                def read(tensor):
                    return cv.remap(tensor[idx].transpose(1, 2, 0), sample, None, cv.INTER_LINEAR)[:, 0]
                target, vc = points+read(flow)/scale, read(scores)
                keep = (vc[:, 0] > .80) & (vc[:, 1] > .50)
                keep &= ((target > crop[:2]+2) & (target < crop[2:]-2)).all(1)
                yield int(frame), points[keep], target[keep]


def fit_board(a, b, quad):
    # Do not extrapolate a homography from the narrow sliver at the frame edge.
    matrix, ok = cv.findHomography(a, b, cv.USAC_MAGSAC, 2.25, maxIters=5000)
    if matrix is not None and ok.sum() > 70:
        width, height = np.ptp(a[ok.ravel() > 0], axis=0)
        q = project(quad, matrix)
        edges = np.linalg.norm(np.roll(q, 1, 0)-q, axis=1)/np.linalg.norm(np.roll(quad, 1, 0)-quad, axis=1)
        if width > 155 and height > 290 and cv.isContourConvex(q) and edges.min() > .68 and edges.max() < 1.45:
            return q, 'plane', int(ok.sum())
    aff, ok = cv.estimateAffinePartial2D(a, b, method=cv.RANSAC, ransacReprojThreshold=2.5)
    if aff is not None and ok.sum() >= 28 and .68 < np.linalg.norm(aff[0, :2]) < 1.4:
        return project(quad, np.vstack([aff, [0, 0, 1]])), 'partial', int(ok.sum())
    return None


def fit_ink(a, b, quad):
    # Camera motion cannot stretch a floating title. Restrict it to translation.
    delta = b-a
    shift = np.median(delta, axis=0)
    good = np.linalg.norm(delta-shift, axis=1) < 2.5
    if good.sum() < 12:
        return None
    return quad+np.median(delta[good], axis=0), 'translation', int(good.sum())


def regularize(times, raw, groups, spec, quad):
    # Work in unique video poses so that repeated frames never acquire new motion.
    keys = np.array(sorted(raw))
    data = np.stack([raw[f].ravel() for f in keys])
    filled = np.array([np.interp(times, keys, col) for col in data.T]).T.reshape(-1, 4, 2)
    if 'exit' in spec:
        end, dx, dy = spec['exit']
        if keys[-1] < end:
            t = np.clip((times-keys[-1])/(end-keys[-1]), 0, 1)
            filled = filled*(1-t[:, None, None])+(quad+[dx,dy])*t[:, None, None]
    poses = np.array([filled[g].mean(0) for g in groups])
    frames = np.array([times[g[0]] for g in groups])
    # Filter perspective more than screen translation. Preserve fast pans.
    center = poses.mean(axis=1, keepdims=True)
    shape = gaussian_filter1d(poses-center, 2.5, axis=0, mode='nearest')
    diff = np.linalg.norm(np.gradient(center[:, 0], axis=0), axis=1)
    slow = np.clip(1-diff/4, 0, 1)[:, None, None]
    center += slow*(gaussian_filter1d(center, 1.45, axis=0, mode='nearest')-center)
    if spec.get('smoothTranslation'):
        center = gaussian_filter1d(center, spec['smoothTranslation'], axis=0, mode='nearest')
    if spec.get('fixedY'):
        center[:, :, 1] = quad[:, 1].mean()
    smooth = center+shape
    # Review pins in screen pixels constrain only the unreliable axis during
    # a partial entrance. Keep the measured scale, tilt and perspective.
    if 'registration' in spec:
        pin = spec['registration']
        for i, frame in enumerate(frames):
            transform = cv.getPerspectiveTransform(quad,np.float32(smooth[i]))
            predicted = project([pin['point']],transform)[0]
            for axis, key in enumerate(('x','y')):
                if key not in pin:
                    continue
                t, v = np.array(pin[key]).T
                if t[0] <= frame <= t[-1]:
                    smooth[i,:,axis] += np.interp(frame,t,v)-predicted[axis]
    lo, hi = spec['hold']
    inside = (frames >= lo) & (frames <= hi)
    if 'ink' in spec:
        line = quad
    else:
        # One rigid drift throughout the reading hold prevents scale breathing.
        dt = frames-spec['anchor']
        speed = np.linalg.lstsq(dt[inside,None], center[inside,0]-quad.mean(0), rcond=None)[0]
        line = quad+(dt[:,None]*speed)[:,None,:]
    mix = np.clip(1-np.maximum(lo-frames, frames-hi)/5, 0, 1)[:,None,None]
    smooth = smooth*(1-mix)+line*mix
    result = np.zeros_like(filled)
    for group, value in zip(groups, smooth):
        result[group] = value
    return result


def evaluate(ref, gray, region, quad, q):
    x,y,r,b = region
    transform = cv.getPerspectiveTransform(np.float32(q),quad)
    transform[:2] -= np.outer([x-32,y-32], transform[2])
    aligned = cv.warpPerspective(gray,transform,(r-x+64,b-y+64))
    response = cv.matchTemplate(aligned,ref[y:b,x:r],cv.TM_CCOEFF_NORMED)
    _, score, _, (u,v) = cv.minMaxLoc(response)
    return [round(score,3),u-32,v-32]


def solve(root, name, spec):
    folder = root/name
    def image(frame, flag=cv.IMREAD_GRAYSCALE):
        return cv.imread(str(root/spec['source']/f'{frame:04d}.png'), flag)
    ref = image(spec['anchor'],cv.IMREAD_COLOR)
    points = sample_mask(spec, ref)
    gray = cv.cvtColor(ref,cv.COLOR_BGR2GRAY)
    if 'polygon' in spec:
        quad = np.float32(spec['quad'])
    else:
        quad = np.float32(spec['origin'])+np.float32([[0,0],[1,0],[1,1],[0,1]])*spec['size']
    raw, report = {}, {}
    for f, a, b in correspondences(folder,spec,points):
        if len(a) < 15 or f < spec.get('rejectBefore', spec['start']):
            continue
        fit = (fit_board if 'polygon' in spec else fit_ink)(a,b,quad)
        if fit:
            raw[f], mode, count = fit
            report[f] = dict(mode=mode,inliers=count,center=raw[f].mean(0).round(2).tolist())
    raw[spec['anchor']] = quad
    times = np.arange(spec['start'],spec['end']+1)
    groups, prev = [], None
    images = []
    for idx, f in enumerate(times):
        current = image(f)
        if prev is None or cv.absdiff(prev[::4,::4],current[::4,::4]).mean() > .85:
            groups.append([])
        groups[-1].append(idx)
        images.append(current)
        prev = current
    fitted = regularize(times,raw,groups,spec,quad)
    if 'landmarks' in spec:
        from board_registration import register_board
        fitted = register_board(images,gray,quad,groups,fitted,spec['landmarks'],spec['start'])
    rows, errors = [], []
    for frame, im, q in zip(times,images,fitted):
        f = int(frame)
        rows.append(dict(frame=f,corners=q.astype(float).round(3).tolist()))
        if 'holdout' in spec:
            check = evaluate(gray,im,spec['holdout'],quad,q)
            report.setdefault(f,{})['check'] = check
            if check[0] > .8:
                errors.append(np.hypot(*check[1:]))
    summary = dict(accepted=len(raw),frames=len(times),poses=len(groups),anchor=spec['anchor'])
    if errors:
        summary.update(samples=len(errors),median=float(np.median(errors)),p95=round(float(np.quantile(errors,.95)),2))
    (folder/'fit.json').write_text(json.dumps(dict(summary=summary,rows=rows,diagnostics=report)))
    print(name,summary,flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('spec',type=Path)
    parser.add_argument('root',type=Path)
    parser.add_argument('scenes',nargs='*')
    parser.add_argument('--infer',type=Path,metavar='MODEL_DIR',
                        help='Run AllTracker first, otherwise reuse previously saved dense flow')
    parser.add_argument('--surfaces',type=Path,help='Write calibrated surfaces to the working directory')
    args=parser.parse_args()
    specs=json.loads(args.spec.read_text())
    if set(args.scenes)-set(specs):
        parser.error('Unknown scene')
    surfaces=json.loads(args.surfaces.read_text()) if args.surfaces else None
    for name,spec in specs.items():
        if args.scenes and name not in args.scenes:
            continue
        if args.infer:
            runner=Path(__file__).with_name('track-temple-board.py')
            subprocess.run([sys.executable,str(runner),'--model-dir',str(args.infer),
                            '--frames',str(args.root/spec['source']),'--output',str(args.root/name),
                            '--start',str(spec['start']),'--anchor',str(spec['anchor']),
                            '--end',str(spec['end']),'--width',str(spec['width']),
                            '--crop',*map(str,spec['crop'])],check=True)
        solve(args.root,name,spec)
        if surfaces:
            scene=next(s for s in surfaces['scenes'] if s['id']==name)
            scene['keyframes']=json.loads((args.root/name/'fit.json').read_text())['rows']
            scene['tracking']=dict(method='AllTracker + OpenCV',anchor=spec['anchor'],source=spec['source'])
    if surfaces:
        (args.root/'surfaces-calibrated.json').write_text(json.dumps(surfaces,indent=2)+'\n')
