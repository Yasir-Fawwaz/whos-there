"""Record the owl's spoken lines with Kokoro (kokoro-onnx).

Usage: python scripts/voice/record.py MODEL_DIR voice/<name> <kokoro voice> scripts/voice/lines.json [--sample]
Voices shipped: heart = af_heart, bella = af_bella, michael = am_michael.
The model files come from https://github.com/thewh1teagle/kokoro-onnx/releases (model-files-v1.0)."""
import json, re, sys
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

model_dir, out_dir, voice, lines_file = sys.argv[1:5]
sample = '--sample' in sys.argv
k = Kokoro(f'{model_dir}/kokoro-v1.0.onnx', f'{model_dir}/voices-v1.0.bin')

def key(line):
    return re.sub(r'[^a-z0-9]+', '-', line.lower()).strip('-')

lines = json.load(open(lines_file))
if sample:
    lines = [lines[8], lines[11]]
    pcm, rate = [], 24000
    for line in lines:
        audio, rate = k.create(line, voice=voice, speed=1.0, lang='en-us')
        pcm += [audio, np.zeros(int(rate * 0.5), dtype=audio.dtype)]
    sf.write(f'{out_dir}/sample-{voice}.wav', np.concatenate(pcm), rate, subtype='PCM_16')
else:
    for line in lines:
        audio, rate = k.create(line, voice=voice, speed=1.0, lang='en-us')
        # trim near-silence at the ends, keep a short tail
        idx = np.where(np.abs(audio) > 0.01)[0]
        if len(idx):
            audio = audio[max(0, idx[0] - 1200): idx[-1] + 3600]
        sf.write(f'{out_dir}/{key(line)}.wav', audio, rate, subtype='PCM_16')
        print(key(line))
