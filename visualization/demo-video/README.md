# Demo video (59 s)

A narrated demo of the project: what the system does (segmentation, classification against chance), the viewer, and the observed
results. Built 2026-11-29 from the numbers in the analysis export (`metrics.json`: Open Quipu revision `00f56d77`, seed 1549,
999 shuffles) and five screenshots of the running viewer. It states results as observed and labels the partial and failed ones;
it makes no claim about what the quipus mean.

## Rebuild

```sh
pip install numpy opencv-python Pillow imageio-ffmpeg
powershell -File tts.ps1 -Out ../../dataset/processed/demo/audio -Rate 2    # Spanish voice built into Windows (Sabina), offline
# put the five screenshots in ../../dataset/processed/demo/stills/: drawing, labels, group, compare, huanuco (.jpg)
python build.py ../../dataset/processed/demo                                 # writes quipu-demo-59s.mp4 (1280x720, 30 fps, AAC audio)
python build.py ../../dataset/processed/demo preview 12 22 34 48            # PNGs of chosen seconds, to check scenes quickly
```

The output goes to `dataset/processed/demo/` (not tracked). Scene length follows the length of each narration clip, so editing
`narration.json` changes the timing; `build.py` refuses a narration that leaves less than 5 s for the closing card.

## Files

`narration.json` the six narration texts · `tts.ps1` voice · `draw.py` drawing helpers · `scenes_*.py` the scenes (title and
pipeline; segmentation and classification; viewer; results and closing card) · `build.py` timeline, audio mix and encoding.

## Limits

The narration is a synthetic voice. The viewer screenshots are 800 px wide, so they look soft at 1280 px. The numbers on screen
are copied by hand from the export; if the analysis is rerun, update `scenes_analysis.py` and `scenes_result.py`.
