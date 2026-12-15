#!/usr/bin/env python3
"""Record the README GIFs from viewer/index.html.

Needs Python 3 with `playwright` and `Pillow`, plus a Chromium browser:
    pip install playwright pillow && python -m playwright install chromium
    python3 scripts/record_gifs.py [--chrome /path/to/chrome]

Frames are captured by pausing the page's animations at exact times, so every
GIF loops cleanly and comes out the same on every run.
"""
import argparse
import asyncio
import io
from pathlib import Path
from urllib.parse import urlencode

from PIL import Image
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
VIEWER = (ROOT / "viewer" / "index.html").as_uri()
OUT = ROOT / "docs" / "assets"
W, H = 360, 140          # the pop-up card
SCALE = 2                # render sharper, then shrink
FPS = 12
LOOP = 3.4               # seconds in one scene loop

SCENES = {
    "edit": "src/app.js",
    "create": "src/utils/dates.js",
    "read": "README.md",
    "search": '"TODO" in src/',
    "agent": "Review the tests",
    "plan": "Approve the plan to begin",
    "knock": "~/Downloads/brand-assets",
    "command": "npm test",
    "web": "docs.example.com",
    "app": "notion › search",
    "delete": "rm -rf dist",
    "push": "git push origin main",
    "admin": "sudo npm install -g …",
    "idle": "",
}
HERO = [("knock", 2.0), ("edit", 1.7), ("command", 1.7), ("web", 1.7), ("delete", 2.0), ("idle", 1.7)]

SEEK = """(t) => {
  for (const a of document.getAnimations()) { a.pause(); a.currentTime = 250 + t; }
  for (const s of document.querySelectorAll('svg')) {
    if (s.pauseAnimations) { s.pauseAnimations(); s.setCurrentTime(t / 1000); }
  }
}"""


def url(scene):
    return f"{VIEWER}?{urlencode({'scene': scene, 'clean': '1', 'agent': 'claude', 'target': SCENES[scene]})}"


async def frames(page, scene, seconds):
    await page.goto(url(scene))
    await page.wait_for_timeout(2100)  # let the entrance finish
    shots = []
    for i in range(round(seconds * FPS)):
        await page.evaluate(SEEK, i * 1000 / FPS)
        shots.append(await page.screenshot(clip={"x": 0, "y": 0, "width": W, "height": H}))
    return shots


def save_gif(shots, path):
    imgs = [Image.open(io.BytesIO(b)).convert("RGB").resize((W, H), Image.LANCZOS) for b in shots]
    # one shared palette, built from frames across the whole clip, so colours do not flicker
    sample = imgs[:: max(1, len(imgs) // 8)]
    strip = Image.new("RGB", (W, H * len(sample)))
    for i, im in enumerate(sample):
        strip.paste(im, (0, H * i))
    palette = strip.quantize(colors=160, method=Image.Quantize.MEDIANCUT)
    out = [im.quantize(palette=palette, dither=Image.Dither.NONE) for im in imgs]
    out[0].save(path, save_all=True, append_images=out[1:], duration=round(1000 / FPS), loop=0, optimize=True)
    print(f"{path.name}  {path.stat().st_size // 1024} KB")


async def main(chrome):
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=chrome) if chrome else await p.chromium.launch()
        page = await browser.new_page(viewport={"width": W, "height": H}, device_scale_factor=SCALE, color_scheme="light")
        for scene in SCENES:
            save_gif(await frames(page, scene, LOOP), OUT / f"scene-{scene}.gif")
        hero = []
        for scene, seconds in HERO:
            hero += await frames(page, scene, seconds)
        save_gif(hero, OUT / "demo.gif")
        await browser.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", help="path to a Chrome or Chromium binary")
    asyncio.run(main(ap.parse_args().chrome))
