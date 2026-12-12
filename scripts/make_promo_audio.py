#!/usr/bin/env python3
"""
Synthesize an upbeat, cute 120 BPM anime music-box / marimba BGM + synced playful SFX
(shimmer, pop chimes, head-pat sparkle, jelly hop boings, scene whooshes) for the 18s promo video.
"""

import os
import wave
import numpy as np

OUT_WAV = "/home/ryuu/.gemini/antigravity/brain/e929c1a8-8e4c-4e32-a1c2-cc742a05ab26/scratch/promo_audio.wav"
SR = 44100
DUR = 18.0
N = int(SR * DUR)


def note_freq(midi: float) -> float:
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def add_bell(bufL, bufR, t0: float, midi: float, dur: float, amp: float = 0.16, pan: float = 0.0):
    i0 = int(t0 * SR)
    n = int(dur * SR)
    if i0 >= N or n <= 0:
        return
    i1 = min(N, i0 + n)
    t = np.arange(i1 - i0) / SR
    f = note_freq(midi)
    # Warm anime marimba / celesta harmonic blend
    sig = (
        1.00 * np.sin(2 * np.pi * f * t)
        + 0.32 * np.sin(2 * np.pi * 2.0 * f * t) * np.exp(-t * 8.0)
        + 0.14 * np.sin(2 * np.pi * 3.0 * f * t) * np.exp(-t * 14.0)
    )
    env = (1.0 - np.exp(-t * 180.0)) * np.exp(-t * (4.2 / max(dur, 0.15)))
    wave_s = sig * env * amp
    gL = np.cos((pan + 1) * np.pi / 4)
    gR = np.sin((pan + 1) * np.pi / 4)
    bufL[i0:i1] += wave_s * gL
    bufR[i0:i1] += wave_s * gR


def add_bass(bufL, bufR, t0: float, midi: float, dur: float, amp: float = 0.14):
    i0 = int(t0 * SR)
    n = int(dur * SR)
    if i0 >= N or n <= 0:
        return
    i1 = min(N, i0 + n)
    t = np.arange(i1 - i0) / SR
    f = note_freq(midi)
    sig = 0.85 * np.sin(2 * np.pi * f * t) + 0.15 * np.sin(2 * np.pi * 2 * f * t)
    env = (1.0 - np.exp(-t * 70.0)) * np.exp(-t * 3.2)
    w = sig * env * amp
    bufL[i0:i1] += w * 0.7
    bufR[i0:i1] += w * 0.7


def add_boing(bufL, bufR, t0: float, amp: float = 0.24):
    """Cute bouncy chibi jelly hop 'boing!' SFX."""
    i0 = int(t0 * SR)
    dur = 0.30
    i1 = min(N, i0 + int(dur * SR))
    t = np.arange(i1 - i0) / SR
    # Upward pitch sweep 280Hz -> 780Hz with gentle wobble
    freq = 280.0 + 500.0 * (1.0 - np.exp(-t * 11.0)) + 45.0 * np.sin(2 * np.pi * 24.0 * t)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    env = (1.0 - np.exp(-t * 220.0)) * np.exp(-t * 10.5)
    sig = (np.sin(phase) + 0.25 * np.sin(2 * phase)) * env * amp
    bufL[i0:i1] += sig * 0.75
    bufR[i0:i1] += sig * 0.75


def add_sparkle(bufL, bufR, t0: float, amp: float = 0.14):
    """Twinkling anime chime arpeggio for head-pat / reveal."""
    notes = [84, 88, 91, 96, 100]
    for k, m in enumerate(notes):
        add_bell(bufL, bufR, t0 + k * 0.055, m, 0.35, amp=amp, pan=(k - 2) * 0.3)


def add_pop(bufL, bufR, t0: float, midi: float = 79, amp: float = 0.15):
    """Crisp cute UI pop for expression switch."""
    i0 = int(t0 * SR)
    dur = 0.09
    i1 = min(N, i0 + int(dur * SR))
    t = np.arange(i1 - i0) / SR
    f = note_freq(midi)
    phase = 2 * np.pi * np.cumsum(f * (1.0 + 0.5 * np.exp(-t * 45.0))) / SR
    env = (1.0 - np.exp(-t * 400.0)) * np.exp(-t * 32.0)
    sig = np.sin(phase) * env * amp
    bufL[i0:i1] += sig * 0.7
    bufR[i0:i1] += sig * 0.7


def add_whoosh(bufL, bufR, t0: float, amp: float = 0.10):
    """Soft airy transition whoosh."""
    i0 = int(t0 * SR)
    dur = 0.22
    i1 = min(N, i0 + int(dur * SR))
    n = i1 - i0
    t = np.arange(n) / SR
    rng = np.random.default_rng(int(t0 * 1000))
    noise = rng.normal(0, 1, n)
    # Simple moving average lowpass for warm soft air whoosh
    k = 18
    smooth = np.convolve(noise, np.ones(k) / k, mode="same")
    env = np.sin(np.pi * t / dur) ** 1.6
    sig = smooth * env * amp
    bufL[i0:i1] += sig * 0.7
    bufR[i0:i1] += sig * 0.7


def main():
    bufL = np.zeros(N, dtype=np.float64)
    bufR = np.zeros(N, dtype=np.float64)

    # Upbeat C-major / F-major / G-major / Am cute anime progression @ 120 BPM (0.5s/beat, 0.25s/eighth)
    # 9 bars x 2.0s = 18.0s
    chords = [
        (48, [60, 64, 67, 72]),  # Cmaj7
        (53, [65, 69, 72, 76]),  # Fmaj7
        (55, [67, 71, 74, 79]),  # G6
        (57, [64, 69, 72, 76]),  # Am7
        (53, [65, 69, 72, 76]),  # Fmaj7
        (55, [67, 71, 74, 79]),  # G
        (52, [64, 67, 71, 76]),  # Em7
        (53, [65, 69, 72, 77]),  # F
        (48, [60, 64, 67, 72]),  # C finale
    ]
    # Bouncy playful melody (eighth-note steps)
    melody = [
        72, 76, 79, 84, 83, 79, 76, 74,
        72, 76, 77, 81, 79, 77, 76, 72,
        74, 79, 83, 86, 84, 83, 79, 76,
        72, 76, 81, 84, 83, 81, 79, 76,
        77, 81, 84, 88, 86, 84, 81, 77,
        79, 83, 86, 88, 86, 83, 79, 74,
        76, 79, 83, 88, 86, 83, 79, 76,
        77, 81, 84, 86, 88, 86, 84, 81,
        84, None, 88, None, 91, None, 96, None,
    ]

    step = 0.25  # 120 BPM eighth note
    for bar_idx, (bass_m, triad) in enumerate(chords):
        bar_t = bar_idx * 2.0
        # Soft bouncy bass on beats 1 and 3
        add_bass(bufL, bufR, bar_t + 0.0, bass_m, 0.75, amp=0.15)
        add_bass(bufL, bufR, bar_t + 1.0, bass_m + 7 if bar_idx < 8 else bass_m, 0.75, amp=0.12)
        # Soft arpeggiated chord sparkle
        for j, cm in enumerate(triad):
            add_bell(bufL, bufR, bar_t + j * 0.5, cm, 0.65, amp=0.055, pan=-0.35 if j % 2 == 0 else 0.35)
        # Light soft hi-hat tick on offbeats
        for off in (0.25, 0.75, 1.25, 1.75):
            if bar_idx < 8:
                add_pop(bufL, bufR, bar_t + off, midi=108, amp=0.025)

    for idx, m in enumerate(melody):
        if m is not None:
            add_bell(bufL, bufR, idx * step, m, 0.42 if idx < 64 else 1.2, amp=0.125, pan=0.15 * np.sin(idx * 0.5))

    # Synced SFX matching render_promo.mjs timeline!
    add_sparkle(bufL, bufR, 1.35, amp=0.14)  # Wireframe reveal!
    add_whoosh(bufL, bufR, 2.75, amp=0.11)   # Cut to expression montage
    for k, et in enumerate([2.8, 3.65, 4.5, 5.35, 6.2]):
        add_pop(bufL, bufR, et, midi=76 + k * 2, amp=0.16)
    add_whoosh(bufL, bufR, 7.15, amp=0.12)   # Cut to Seaside Terrace
    add_sparkle(bufL, bufR, 7.65, amp=0.16)  # Head-pat hearts!
    add_boing(bufL, bufR, 9.0, amp=0.26)     # Raise-hand Hop #1!
    add_boing(bufL, bufR, 9.9, amp=0.26)     # Raise-hand Hop #2!
    add_whoosh(bufL, bufR, 10.75, amp=0.12)  # Cut to Flower Bedroom
    add_whoosh(bufL, bufR, 12.75, amp=0.12)  # Cut to Glass Conservatory
    add_sparkle(bufL, bufR, 12.85, amp=0.12)
    add_whoosh(bufL, bufR, 14.75, amp=0.12)  # Cut to OBS Green Screen
    add_whoosh(bufL, bufR, 15.95, amp=0.12)  # Final Seaside Finale
    add_boing(bufL, bufR, 16.0, amp=0.25)    # Finale Hop!
    add_sparkle(bufL, bufR, 16.95, amp=0.16) # Final Head-pat shimmer!

    # Smooth fade-in (0.15s) & fade-out (0.6s) + soft limiter
    fade_in = np.linspace(0, 1, int(0.15 * SR))
    fade_out = np.linspace(1, 0, int(0.60 * SR))
    bufL[: len(fade_in)] *= fade_in
    bufR[: len(fade_in)] *= fade_in
    bufL[-len(fade_out) :] *= fade_out
    bufR[-len(fade_out) :] *= fade_out

    peak = max(np.abs(bufL).max(), np.abs(bufR).max(), 1e-6)
    norm = 0.88 / peak
    stereo = np.stack([bufL * norm, bufR * norm], axis=1)
    pcm = np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16)

    os.makedirs(os.path.dirname(OUT_WAV), exist_ok=True)
    with wave.open(OUT_WAV, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    print(f"Saved synced anime BGM + SFX: {OUT_WAV} ({DUR}s stereo)")


if __name__ == "__main__":
    main()
