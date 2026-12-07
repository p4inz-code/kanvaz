"""Sound for the Kanvaz promo: the licensed music bed plus original interface sounds made here in code.
Usage: python tools/promo/audio.py <cut>-<format>  (reads promo-render/<tag>-meta.json, writes <tag>.wav and the muxed mp4)

Music: Minimal Techno 01 by Alejandro Magana (A. M.), Mixkit Stock Music Free License. 128 BPM. The first kick is at 0.415 s in the file,
so the music is cut from there to put beat one of the film on a kick. See docs/promo/MUSIC_CREDITS.md.
"""
import json, os, sys, subprocess, wave
import numpy as np

TMP = 'C:/Users/Admin/AppData/Local/Temp/'
MUSIC = TMP + 'music/m162.mp3'
MUSIC_T0 = 0.415
SR = 48000
BEAT = 60.0 / 128.0


def noise(n, seed):
    return np.random.RandomState(seed).uniform(-1, 1, n).astype(np.float32)


def onepole(x, cutoff):
    """low-pass with a cutoff that may change per sample (array) or be fixed"""
    y = np.zeros_like(x)
    a = np.exp(-2 * np.pi * np.asarray(cutoff) / SR)
    if np.ndim(a) == 0:
        a = np.full_like(x, a)
    s = 0.0
    for i in range(len(x)):
        s = (1 - a[i]) * x[i] + a[i] * s
        y[i] = s
    return y


def put(mix, t, sig, gain):
    i = int(t * SR)
    if i < 0:
        sig = sig[-i:]
        i = 0
    n = min(len(sig), len(mix) - i)
    if n > 0:
        mix[i:i + n] += sig[:n] * gain


def click(seed=1):
    n = int(0.06 * SR)
    t = np.arange(n) / SR
    env = np.exp(-t * 170)
    tone = np.sin(2 * np.pi * 2100 * t) * np.exp(-t * 120)
    hf = noise(n, seed)
    hf = hf - onepole(hf, 2500)
    return (tone * 0.5 + hf * 0.7) * env


def thock(seed=2):
    n = int(0.16 * SR)
    t = np.arange(n) / SR
    f = 150 * np.exp(-t * 14) + 60
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 26) + (noise(n, seed) - onepole(noise(n, seed), 3000)) * np.exp(-t * 90) * 0.4


def whoosh(dur=0.34, seed=3):
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    cutoff = 300 * (22 ** t)           # sweeps up from 300 Hz to about 6.6 kHz
    x = onepole(noise(n, seed), cutoff)
    env = np.sin(np.pi * t) ** 2
    return x * env * 2.2


def riser(dur, seed=4):
    n = int(dur * SR)
    t = np.linspace(0, 1, n)
    x = noise(n, seed)
    x = x - onepole(x, 400 + 6000 * t ** 2)
    return x * (t ** 2.2) * 1.4


def impact(seed=5):
    n = int(1.1 * SR)
    t = np.arange(n) / SR
    low = np.sin(2 * np.pi * (46 + 40 * np.exp(-t * 9)) * t) * np.exp(-t * 4.5)
    hit = onepole(noise(n, seed), 1800) * np.exp(-t * 18)
    return low * 0.9 + hit * 0.5


def main():
    tag = sys.argv[1]
    meta = json.load(open(TMP + 'promo-render/%s-meta.json' % tag))
    total = meta['total']
    tail = 0.0
    n = int((total + tail) * SR)
    # music through ffmpeg, cut at the first kick
    mus_wav = TMP + 'promo-render/%s-music.wav' % tag
    fade_out = 1.4
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(MUSIC_T0), '-t', str(total), '-i', MUSIC, '-ac', '2', '-ar', str(SR),
                           '-af', 'afade=t=out:st=%.3f:d=%.3f' % (total - fade_out, fade_out), mus_wav])
    w = wave.open(mus_wav)
    raw = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    m = raw.reshape(-1, 2)
    mix = np.zeros((n, 2), dtype=np.float32)
    mix[:min(n, len(m))] += m[:n] * 0.78
    fx = np.zeros(n, dtype=np.float32)
    for t in meta['clicks']:
        put(fx, t, click(int(t * 100) % 97), 0.30)
    for t in meta['lands']:
        put(fx, t, thock(int(t * 100) % 89), 0.22)
    for t in meta['wipes']:
        put(fx, t - 0.28, whoosh(0.34, int(t * 10) % 83), 0.20)
    end = [s for s in meta['shots'] if s['name'] == 'end']
    if end:
        e = end[0]['start']
        put(fx, e - 2 * BEAT, riser(2 * BEAT), 0.32)
        put(fx, e, impact(), 0.55)
    mix[:, 0] += fx
    mix[:, 1] += fx
    peak = np.max(np.abs(mix))
    if peak > 0.97:
        mix *= 0.97 / peak
    out_wav = TMP + 'promo-render/%s.wav' % tag
    with wave.open(out_wav, 'wb') as o:
        o.setnchannels(2); o.setsampwidth(2); o.setframerate(SR)
        o.writeframes((np.clip(mix, -1, 1) * 32767).astype(np.int16).tobytes())
    # loudness to about -14 LUFS, true peak -1 dB, then mux
    norm = TMP + 'promo-render/%s-norm.wav' % tag
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', out_wav, '-af', 'loudnorm=I=-14:TP=-1.0:LRA=9', '-ar', str(SR), norm])
    silent = TMP + 'promo-render/%s-silent.mp4' % tag
    final = TMP + 'promo-render/%s.mp4' % tag
    subprocess.check_call(['ffmpeg', '-y', '-loglevel', 'error', '-i', silent, '-i', norm, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest',
                           '-movflags', '+faststart', final])
    print('wrote', final)


if __name__ == '__main__':
    main()
