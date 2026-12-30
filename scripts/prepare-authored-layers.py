"""Replace aligned cutouts inside job-local textures without editing the master."""

import json
from pathlib import Path
import re
import sys

import cv2


def rgba(path):
    image = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if image is None or image.ndim != 3 or image.shape[2] != 4 or image.dtype != "uint8":
        raise ValueError("Expected an RGBA scene layer")
    return image


def replace_layer(texture, layer):
    x, y, width, height = layer["rect"]
    if min(x, y) < 0 or min(width, height) < 1 or x + width > texture.shape[1] or y + height > texture.shape[0]:
        raise ValueError("Scene layer is outside the texture")
    cutout = rgba(layer["cutout"])
    alpha = cutout[:, :, 3]
    if alpha.max() < 128 or alpha.min() > 20:
        raise ValueError("Expected a visible subject with a transparent background")

    # The shared cutout service already aligned the entire reference canvas.
    # Resample with premultiplied alpha so transparent edges stay clean.
    if cutout.shape[:2] != (height, width):
        pixels = cv2.cvtColor(cutout, cv2.COLOR_RGBA2mRGBA)
        pixels = cv2.resize(pixels, (width, height), interpolation=cv2.INTER_LINEAR)
        cutout = cv2.cvtColor(pixels, cv2.COLOR_mRGBA2RGBA)
    texture[y:y + height, x:x + width] = cutout


def prepare(source, destination, layers):
    replacements = {}
    for layer in layers:
        name = layer["file"]
        if not re.fullmatch(r"[a-z]+\.png", name):
            raise ValueError("Invalid authored texture name")
        replacements.setdefault(name, []).append(layer)

    destination.mkdir()
    for original in source.iterdir():
        if original.name not in replacements:
            (destination / original.name).symlink_to(original)
    # Some textures contain multiple people. Write each texture once, preserving
    # all regions whose studio artwork the customer chose to keep.
    for name, parts in replacements.items():
        texture = rgba(source / name)
        for layer in parts:
            replace_layer(texture, layer)
        if not cv2.imwrite(str(destination / name), texture):
            raise OSError("Could not prepare the scene texture")


if __name__ == "__main__":
    prepare(Path(sys.argv[1]), Path(sys.argv[2]), json.loads(sys.argv[3]))
