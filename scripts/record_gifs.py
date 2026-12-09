#!/usr/bin/env python3
"""Record the README GIFs from viewer/index.html.

Needs: Python 3 with `playwright`, a Chromium or Chrome browser, and ffmpeg.
    pip install playwright && python -m playwright install chromium
    python3 scripts/record_gifs.py [--chrome /path/to/chrome]
"""
import argparse
import asyncio
import shutil
import subprocess
import tempfile
from pathlib import Path

from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parent.parent
VIEWER = (ROOT / "viewer" / "index.html").as_uri()
OUT = ROOT / "docs" / "assets"
WIDTH, HERO_H, STAGE_H = 440, 420, 306
SECONDS = 2.6
SKIP = 0.9  # page load at the start of each recording

SCENES = {
    "knock": dict(agent="claude", target="~/Documents/notes.txt"),
    "read": dict(agent="claude", target="src/app.js", phase="pre"),
    "write": dict(agent="claude", target="src/app.js"),
    "create": dict(agent="claude", target="src/new-feature.js"),
    "delete": dict(agent="claude", target="rm -rf build/"),
    "command": dict(agent="claude", target="npm test"),
    "web": dict(agent="claude", target="docs.example.com"),
    "tool": dict(agent="claude", target="calendar › create_event"),
    "search": dict(agent="claude", target="TODO", phase="pre"),
    "agent": dict(agent="claude", target="Explore the codebase", phase="pre"),
    "idle": dict(agent="claude"),
}
HERO = [
    ("knock", dict(agent="claude", target="~/Documents/notes.txt")),
    ("write", dict(agent="codex", target="src/app.js")),
    ("command", dict(agent="gemini", target="npm test")),
    ("web", dict(agent="claude", target="docs.example.com")),
    ("delete", dict(agent="claude", target="rm -rf build/")),
    ("idle", dict(agent="claude")),
]


def url(scene, opts):
    from urllib.parse import urlencode
    q = {"scene": scene, "clean": "1", "phase": opts.get("phase", "ask"),
         "agent": opts.get("agent", "claude"), "target": opts.get("target", ""),
         "project": "my-app"}
    return f"{VIEWER}?{urlencode(q)}"


async def record(browser, address, height, tmp):
    ctx = await browser.new_context(viewport={"width": WIDTH, "height": height},
                                    record_video_dir=str(tmp),
                                    record_video_size={"width": WIDTH, "height": height})
    page = await ctx.new_page()
    await page.goto(address)
    await page.wait_for_timeout(int((SKIP + SECONDS) * 1000))
    video = await page.video.path()
    await ctx.close()
    return Path(video)


def to_gif(src, dst, width, seconds=SECONDS):
    filt = (f"fps=15,scale={width}:-1:flags=lanczos,split[a][b];"
            "[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(SKIP), "-t", str(seconds),
                    "-i", str(src), "-vf", filt, "-loop", "0", str(dst)], check=True)


async def main(chrome):
    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg is required")
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        async with async_playwright() as p:
            browser = await p.chromium.launch(executable_path=chrome) if chrome else await p.chromium.launch()
            for name, opts in SCENES.items():
                video = await record(browser, url(name, opts), STAGE_H, tmp)
                to_gif(video, OUT / f"scene-{name}.gif", 220)
                print("scene", name)
            clips = []
            for i, (name, opts) in enumerate(HERO):
                video = await record(browser, url(name, opts), HERO_H, tmp)
                clip = tmp / f"hero-{i}.mp4"
                subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-ss", str(SKIP), "-t", str(SECONDS),
                                "-i", str(video), "-r", "15", str(clip)], check=True)
                clips.append(clip)
            await browser.close()
        listing = tmp / "list.txt"
        listing.write_text("".join(f"file '{c}'\n" for c in clips))
        joined = tmp / "hero.mp4"
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
                        "-i", str(listing), "-c", "copy", str(joined)], check=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(joined), "-vf",
                        "fps=15,scale=440:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];"
                        "[b][p]paletteuse=dither=bayer:bayer_scale=4", "-loop", "0", str(OUT / "demo.gif")], check=True)
        print("hero demo.gif")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--chrome", help="path to a Chrome/Chromium executable")
    asyncio.run(main(ap.parse_args().chrome))
