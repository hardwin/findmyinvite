"""Refine an AllTracker plane from visible landmarks on the clean source.

Fit one correction per distinct source pose, shared by all lines. The affine
part evolves smoothly while the translation can follow a sudden camera pan.
"""
import cv2 as cv
import numpy as np
from scipy.sparse import block_diag, diags, eye, kron
from scipy.sparse.linalg import spsolve


def project(points, H):
    return cv.perspectiveTransform(np.float32(points)[None], H)[0]


def peak(values, index):
    if index == 0 or index == len(values)-1:
        return float(index)
    a, b, c = values[index-1:index+2]
    if b <= a or b <= c:
        return float(index)
    return index+.5*(a-c)/(a-2*b+c)


def bright_edge(image, x, y):
    # Only measure across the inside rim. A plain vertical edge gives no
    # information about vertical motion and must not influence that axis.
    band = image[y-10:y+11, x-19:x+22].astype(float)
    gradient = band[:, 6:]-band[:, :-6]
    gradient[(band[:, 6:] < 152) | (band[:, :-6] > 146)] = 0
    profile = gradient.mean(axis=0)
    i = profile.argmax()
    if profile[i] < 40 or i == 0 or i == len(profile)-1:
        return np.nan
    return peak(profile, i)-16


def match_patch(aligned, reference, x, y, w, h):
    margin = 32
    area = aligned[y-h-margin:y+h+margin, x-w-margin:x+w+margin]
    template = reference[y-h:y+h, x-w:x+w]
    values = cv.matchTemplate(area, template, cv.TM_CCOEFF_NORMED)
    _, score, _, (u, v) = cv.minMaxLoc(values)
    offset = np.array([peak(values[v], u), peak(values[:, u], v)])-margin
    return offset, np.clip((score-.80)/.12, 0, 1)


def solve_axis(basis, delta, weight, corners, damping):
    n = len(basis)
    design = block_diag(list(basis), format='csr')
    accel = diags([np.ones(n-2), -2*np.ones(n-2), np.ones(n-2)], [0, 1, 2], shape=(n-2, n))
    smoothing = kron(accel, diags([.03, damping, damping]))
    prior = kron(eye(n), diags([.001, .12, .12]))
    regularizer = smoothing.T @ smoothing + prior.T @ prior
    weights = weight.ravel()
    for _ in range(4):
        weighted = design.T @ diags(weights)
        params = spsolve(weighted @ design + regularizer, weighted @ delta.ravel())
        residual = np.abs(design @ params-delta.ravel())
        weights = weight.ravel()/np.maximum(1, residual)**2
    return (corners @ params.reshape(n, 3, 1))[:, :, 0]


def register_board(images, reference, quad, groups, poses, settings, start):
    patches, edges = settings['patches'], settings.get('brightEdges', [])
    points = np.float32([p[:2] for p in patches] + edges)
    offsets = [bright_edge(reference, x, y) for x, y in edges]
    if not np.all(np.isfinite(offsets)):
        raise ValueError('The reference board rim is not visible.')
    origin = np.mean(quad, axis=0)
    scale = np.ptp(quad, axis=0)/2
    coordinates, differences, weights, corner_basis = [], [], [], []
    for g in groups:
        image = images[g[0]]
        H = cv.getPerspectiveTransform(quad, np.float32(poses[g[0]]))
        aligned = cv.warpPerspective(image, np.linalg.inv(H), reference.shape[::-1], flags=cv.INTER_CUBIC)
        predicted = project(points, H)
        offsets_here = np.zeros_like(predicted)
        confidence = np.zeros_like(predicted)
        for i, (x, y, w, h, wx, wy) in enumerate(patches):
            shift, certainty = match_patch(aligned, reference, x, y, w, h)
            dx, dy = project([points[i]+shift], H)[0]
            if w < dx < image.shape[1]-w and h < dy < image.shape[0]-h and np.abs(shift).max() < 15:
                offsets_here[i] = shift
                confidence[i] = np.array([wx, wy])*certainty
        for j, (x, y) in enumerate(edges):
            i = j+len(patches)
            if 10 < predicted[i, 0] < image.shape[1]-10:
                dx = bright_edge(aligned, x, y)-offsets[j]
                if np.isfinite(dx):
                    offsets_here[i, 0] = dx
                    confidence[i, 0] = 2
        center = project([origin], H)[0]
        coordinates.append(np.column_stack([np.ones(len(points)), (predicted-center)/scale]))
        differences.append(project(points+offsets_here, H)-predicted)
        weights.append(confidence)
        corner_basis.append(np.column_stack([np.ones(4), (poses[g[0]]-center)/scale]))
    update = np.stack([solve_axis(coordinates, np.array(differences)[:, :, axis],
                                  np.array(weights)[:, :, axis], np.array(corner_basis),
                                  settings.get('damping', 2)) for axis in (0, 1)], axis=-1)
    result = poses.copy()
    for group, correction in zip(groups, update):
        result[group] += correction
    # Near-duplicate pictures may have different frame-wide motion (petals
    # or people moving). Link their board shape and retain the measured flow.
    group_for = {idx: group for group in groups for idx in group}
    for f, dx, dy in settings.get('rigidSteps', []):
        first, second = group_for[f-start-1], group_for[f-start]
        if first is second:
            raise ValueError('Cannot move an exactly repeated picture.')
        delta = np.array([dx, dy])
        mean = (result[first[0]] + result[second[0]])/2
        result[first] = mean-delta/2
        result[second] = mean+delta/2
    if not np.all(np.isfinite(result)) or any(not cv.isContourConvex(np.float32(q)) for q in result):
        raise ValueError('Invalid calibrated board geometry.')
    return result
