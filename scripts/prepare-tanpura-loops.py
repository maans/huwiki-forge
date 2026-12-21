#!/usr/bin/env python3
"""Build phase-aligned seamless FLAC loops from the licensed Freesound HQ previews.

Usage: python scripts/prepare-tanpura-loops.py /path/to/source-mp3-directory
Requires ffmpeg, numpy and scipy; input filenames are Freesound sound IDs.
"""
from pathlib import Path
import sys, subprocess, json
import numpy as np
from scipy import signal

RATE = 32000
DST = Path(__file__).resolve().parents[1] / 'assets/music/drones'
# Recorded Sa (Hz), preferred central cut start, target duration, source ID.
RECIPES = [
    ('tanpura-pa-cs', 138.5, 3.2, 27, '153263'),
    # Spoken introduction near 6–11 s: take the stable instrumental passage after it.
    ('tanpura-ma-cs', 138.5, 15.2, 34, '153265'),
    ('tanpura-pa-e', 162.1, 2.2, 17, '148850'),
    ('tanpura-pa-b', 121.0, 21.0, 29, '194435'),
]

def loop(src, start_seconds, duration):
    raw = subprocess.check_output(['ffmpeg','-v','error','-i',str(src),'-ar',str(RATE),'-ac','2','-f','f32le','-'])
    y = np.frombuffer(raw, '<f4').reshape(-1, 2).astype(np.float64)
    y = signal.sosfiltfilt(signal.butter(2, 30, fs=RATE, btype='highpass', output='sos'), y, axis=0)
    a = round(start_seconds * RATE)
    n = round(.65*RATE)
    head = y[a:a+n]
    # Match the waveform, not just zero crossings: choose a musically near
    # endpoint whose stereo shape and energy agree with the first overlap.
    lo = a + round((duration-1.6)*RATE)-n
    hi = min(len(y)-n, a + round((duration+1.6)*RATE)-n)
    region = y[lo:hi+n]
    energy = np.vstack([np.zeros((1,2)),np.cumsum(region**2,axis=0)])
    tail_energy = (energy[n:]-energy[:-n]).sum(axis=1)
    dot = sum(signal.correlate(region[:,i], head[:,i], mode='valid', method='fft') for i in range(2))
    head_energy = (head**2).sum()
    score = dot / np.maximum(1e-12, np.sqrt(tail_energy*head_energy)) - .13*np.abs(np.log(np.maximum(1e-12,tail_energy/head_energy)))
    b = lo + int(np.argmax(score)); corr = float(np.max(score))
    # The last sample blends into the *end* of the head, which the first
    # sample continues immediately. Smooth equal-power for low correlation,
    # smooth unity-amplitude for correlated overlaps.
    w = .5-.5*np.cos(np.linspace(0,np.pi,n))
    if corr < .4:
        gain_head, gain_tail = np.sqrt(w), np.sqrt(1-w)
    else:
        gain_head, gain_tail = w, 1-w
    mix = y[b:b+n]*gain_tail[:,None] + head*gain_head[:,None]
    out = np.concatenate((y[a+n:b],mix))
    # Match perceived level while preserving individual plucks and dynamics.
    rms = np.sqrt(np.mean(out**2)); gain = min(.82/np.max(np.abs(out)),10**(-19/20)/rms)
    out *= gain
    seam = float(np.max(np.abs(out[0]-out[-1])))
    d99 = float(np.percentile(np.max(np.abs(np.diff(out,axis=0)),axis=1),99))
    assert seam <= max(.01,d99), (src,seam,d99)
    pcm=np.rint(out*32767).astype('<i2')
    return pcm, dict(seconds=round(len(pcm)/RATE,4), overlapSeconds=n/RATE, seamStep=round(seam,6), adjacentStepP99=round(d99,6), overlapCorrelation=round(corr,4), peak=round(float(np.max(abs(out))),4), rmsDb=round(float(20*np.log10(np.sqrt(np.mean(out**2)))),2), cutStart=start_seconds, cutEnd=round((b+n)/RATE,4))

def main():
    DST.mkdir(parents=True,exist_ok=True)
    stats=[]
    for name,hz,start,duration,id in RECIPES:
        pcm,info=loop(Path(sys.argv[1])/(id+'.mp3'),start,duration)
        out=DST/(name+'.flac')
        subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(RATE),'-ac','2','-i','-','-c:a','flac','-compression_level','8',str(out)],input=pcm.tobytes(),check=True)
        # Verify the exported lossless file decodes exactly to its loop PCM.
        decoded=subprocess.check_output(['ffmpeg','-v','error','-i',str(out),'-f','s16le','-'])
        assert decoded == pcm.tobytes(), name
        stats.append(dict(file=out.name,sourceId=id,saHz=hz,sampleRate=RATE,channels=2,bytes=out.stat().st_size,**info))
    (DST/'loop-analysis.json').write_text(json.dumps(stats,indent=2)+'\n')
    print(json.dumps(stats,indent=2))
if __name__=='__main__': main()
