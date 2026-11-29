"""Build the 59-second demo video: narration (Windows voice) + animated scenes + screenshots of the viewer.

    python tts.ps1 ...                       (see README: one WAV per scene in <out>/audio)
    python build.py <out folder>             writes <out>/quipu-demo-59s.mp4

Needs: numpy, opencv-python, Pillow, imageio-ffmpeg (for its bundled ffmpeg)."""

import json
import subprocess
import sys
import wave
from pathlib import Path

import imageio_ffmpeg
import numpy as np

import draw
import scenes_analysis
import scenes_demo
import scenes_intro
import scenes_result

TOTAL, LEAD, GAP, OUTRO = 59.0, 0.5, 0.45, 5.0
HERE = Path(__file__).parent
SCENES = [scenes_intro.scene_title, scenes_intro.scene_pipeline, scenes_analysis.scene_segmentation,
          scenes_analysis.scene_classification, scenes_demo.scene_demo, scenes_result.scene_results]


def read_wav(path):
    with wave.open(str(path)) as w:
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16), w.getframerate()


def timeline(out):
    """Start and end second of each scene, from the length of its narration."""
    narration = json.loads((HERE / "narration.json").read_text(encoding="utf-8"))
    spans, at = [], LEAD
    for scene in narration:
        samples, rate = read_wav(out / "audio" / f"{scene['id']}.wav")
        spans.append((at, at + len(samples) / rate, scene["text"]))
        at += len(samples) / rate + GAP
    assert at - GAP < TOTAL - OUTRO, f"narration too long: {at - GAP:.1f} s"
    return spans


def mix_audio(out, spans):
    rate = 22050
    track = np.zeros(int(TOTAL * rate), dtype=np.int16)
    narration = json.loads((HERE / "narration.json").read_text(encoding="utf-8"))
    for (start, _, _), scene in zip(spans, narration):
        samples, sr = read_wav(out / "audio" / f"{scene['id']}.wav")
        assert sr == rate
        i = int(start * rate)
        track[i : i + len(samples)] = samples
    path = out / "narration-mix.wav"
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(track.tobytes())
    return path


def subtitles(f, text, t, start, end):
    fade = min(1, (t - start) / 0.3, (end + 0.2 - t) / 0.3)
    f.rect(0, 628, draw.W, 92, fill=draw.PAPER)
    f.line((0, 628), (draw.W, 628), draw.LINE, 2)
    f.wrapped((640, 640), text, "sans", 25, 1120, draw.INK, "ma", line_gap=1.2, alpha=max(fade, 0))


def frame_at(t, spans):
    """Each scene runs from its own narration start to the next one's; the last one hands over to the closing card."""
    f = draw.Frame()
    bounds = [0.0] + [start for start, _, _ in spans[1:]] + [TOTAL - OUTRO]
    for i, (scene, (start, end, text)) in enumerate(zip(SCENES, spans)):
        if bounds[i] <= t < bounds[i + 1]:
            scene(f, t - bounds[i], bounds[i + 1] - bounds[i])
            if start <= t <= end + 0.2:
                subtitles(f, text, t, start, end)
            break
    else:
        scenes_result.scene_outro(f, t - (TOTAL - OUTRO), OUTRO)
    f.rect(0, 0, draw.W * min(t / TOTAL, 1), 5, fill=draw.INK)
    return f


def main(out):
    spans = timeline(out)
    scenes_demo.load(out / "stills")
    audio = mix_audio(out, spans)
    target = out / "quipu-demo-59s.mp4"
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    cmd = [ffmpeg, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{draw.W}x{draw.H}", "-r", str(draw.FPS),
           "-i", "-", "-i", str(audio), "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "160k", "-t", str(TOTAL), str(target)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(int(TOTAL * draw.FPS)):
        proc.stdin.write(frame_at(i / draw.FPS, spans).bytes())
    proc.stdin.close()
    proc.wait()
    print(target, target.stat().st_size // 1024, "KB")


def preview(out, seconds):
    """Write PNGs of chosen moments, to look at the scenes before rendering everything."""
    from PIL import Image

    spans = timeline(out)
    scenes_demo.load(out / "stills")
    for s in seconds:
        Image.frombytes("RGB", (draw.W, draw.H), frame_at(s, spans).bytes()).save(out / f"preview-{s:05.1f}.png")


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    if len(sys.argv) > 2 and sys.argv[2] == "preview":
        preview(folder, [float(x) for x in sys.argv[3:]])
    else:
        main(folder)
