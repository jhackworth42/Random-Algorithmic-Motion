"""Independent integrity, physical-consistency and media-clock checks.

This file does not extract the displayed features or alter delivered media.
It checks the supplied recording's identity, aligned numeric arrays, bounded
descriptors and observed audio/video timing. A passing receipt does not turn
pitch/key/tempo candidates into a verified musical transcription.
"""
from __future__ import annotations
import argparse
from fractions import Fraction
import hashlib
import json
import math
from pathlib import Path
import subprocess

import numpy as np
from scipy.signal import correlate

ROOT = Path(__file__).resolve().parent
RATE = 44100


def sha256(path):
    h = hashlib.sha256()
    with Path(path).open('rb') as f:
        while block := f.read(1024 * 1024):
            h.update(block)
    return h.hexdigest()


def run(args):
    return subprocess.check_output(args)


def decode_audio(path, channels=1):
    raw = run(['ffmpeg', '-v', 'error', '-threads', '1', '-i', str(path),
               '-map', '0:a:0', '-ac', str(channels), '-ar', str(RATE),
               '-f', 'f32le', 'pipe:1'])
    result = np.frombuffer(raw, '<f4')
    return result if channels == 1 else result.reshape(-1, channels)


def first(mapping, *keys):
    for key in keys:
        if key in mapping:
            return mapping[key]
    return None


def validate_features(features, catalog, source):
    z = np.load(features, allow_pickle=False)
    cat = json.loads(Path(catalog).read_text())
    meta = cat.get('metadata', {})
    expected_hash = first(meta, 'source_sha256', 'audio_sha256', 'source_audio_sha256')
    source_hash = sha256(source)
    assert expected_hash == source_hash, ('Source identity mismatch', expected_hash, source_hash)
    decoded = decode_audio(source, 2)
    duration = len(decoded) / RATE
    declared = first(meta, 'duration', 'decoded_duration', 'source_duration')
    assert declared is not None and abs(float(declared) - duration) < 2 / RATE

    required = ['time', 'scalar_values', 'scalar_keys', 'bands_db', 'bands_share',
                'chroma', 'spectrum_db', 'spectrum_time', 'spectrum_hz',
                'rhythm_map', 'rhythm_time', 'rhythm_bpm',
                'structure_similarity', 'structure_time', 'onsets_time', 'onsets_strength']
    assert all(k in z for k in required), [k for k in required if k not in z]
    times = np.asarray(z['time'], float)
    values = np.asarray(z['scalar_values'], float)
    keys = [str(k) for k in z['scalar_keys']]
    n, k = values.shape
    assert len(times) == n and len(keys) == k and len(set(keys)) == k
    assert np.all(np.diff(times) > 0) and times[0] >= 0 and times[-1] < duration + 1e-8
    dt = float(np.median(np.diff(times)))
    assert abs(dt - .02) < 1e-7
    assert np.max(np.abs(np.diff(times) - dt)) < 2e-5
    assert np.isfinite(values).all(), 'All raw placeholders must be finite; validity is explicit.'
    if 'scalar_valid' in z:
        valid = np.asarray(z['scalar_valid'], bool)
        assert valid.shape == values.shape
    else:
        raise AssertionError('Missing explicit scalar_valid array')
    entries = cat.get('scalars', [])
    if isinstance(entries, dict):
        definitions = entries
    else:
        definitions = {item['key']: item for item in entries}
    assert set(keys) == set(definitions), ('Catalog/raw scalar mismatch', set(keys) ^ set(definitions))
    for key in keys:
        d = definitions[key]
        assert d.get('unit') is not None and d.get('description') and d.get('kind'), key

    for name in ['bands_db', 'bands_share', 'chroma']:
        a = np.asarray(z[name], float)
        assert a.ndim == 2 and a.shape[0] == n and np.isfinite(a).all(), name
    shares = np.asarray(z['bands_share'], float)
    assert shares.min() >= -1e-6 and shares.max() <= 1 + 1e-6
    share_sums = shares.sum(axis=1)
    # Bands may omit DC/ultrasonic bins; sum can be below1 if denominator uses
    # the entire analyzed spectrum. It must never exceed total signal power.
    assert share_sums.max() <= 1 + 2e-5
    chroma = np.asarray(z['chroma'], float)
    assert chroma.shape[1] == 12 and chroma.min() >= -1e-7
    audible = np.asarray(z['valid_audio'], bool)
    assert audible.shape == (n,)
    assert np.max(np.abs(chroma[audible].sum(axis=1) - 1)) < 2e-5
    assert np.max(np.abs(chroma[~audible])) < 1e-8

    index = {key: i for i, key in enumerate(keys)}
    identities = {}
    def observed(name):
        return values[:, index[name]]
    def common(*names):
        return np.all(valid[:, [index[name] for name in names]], axis=1)
    needed = ['rms_dbfs', 'peak_dbfs', 'crest_db', 'left_dbfs', 'right_dbfs',
              'stereo_balance', 'stereo_correlation', 'side_energy_fraction']
    if all(key in index for key in needed):
        use = common(*needed)
        left = 10 ** (observed('left_dbfs')[use] / 10)
        right = 10 ** (observed('right_dbfs')[use] / 10)
        energy = 10 ** (observed('rms_dbfs')[use] / 10)
        rms_error = float(np.max(np.abs(energy - (left + right) / 2) / np.maximum(energy, 1e-15)))
        balance = (right - left) / (right + left)
        balance_error = float(np.max(np.abs(balance - observed('stereo_balance')[use])))
        cross = observed('stereo_correlation')[use] * np.sqrt(left * right)
        side = (left + right - 2 * cross) / (2 * (left + right))
        side_error = float(np.max(np.abs(side - observed('side_energy_fraction')[use])))
        crest_error = float(np.max(np.abs(observed('peak_dbfs')[use] - observed('rms_dbfs')[use] - observed('crest_db')[use])))
        assert rms_error < 2e-5 and balance_error < 2e-5 and side_error < 2e-5 and crest_error < 2e-5
        identities.update(stereo_rms_relative_error=rms_error, stereo_balance_max_error=balance_error,
                          mid_side_fraction_max_error=side_error, crest_max_error_db=crest_error)
    if 'harmonic_fraction' in index and 'percussive_fraction' in index:
        use = common('harmonic_fraction', 'percussive_fraction')
        error = float(np.max(np.abs(observed('harmonic_fraction')[use] + observed('percussive_fraction')[use] - 1)))
        assert error < 2e-6
        identities['sustained_transient_complement_error'] = error
    if 'recurrence_lag_s' in index:
        lag = observed('recurrence_lag_s')[valid[:, index['recurrence_lag_s']]]
        assert lag.min() >= 2 - 1e-6 and lag.max() <= 16 + 1e-6
    assert meta.get('uses_authored_beat_grid') is False and meta.get('uses_authored_A_B') is False

    matrices = {}
    for field, time_key, axis_key in [
            ('spectrum_db', 'spectrum_time', 'spectrum_hz'),
            ('rhythm_map', 'rhythm_time', 'rhythm_bpm')]:
        a = np.asarray(z[field], float)
        t = np.asarray(z[time_key], float)
        axis = np.asarray(z[axis_key], float)
        assert a.shape == (len(t), len(axis)), (field, a.shape, len(t), len(axis))
        assert np.isfinite(a).all() and np.isfinite(t).all() and np.isfinite(axis).all()
        assert np.all(np.diff(t) > 0) and np.all(np.diff(axis) > 0)
        assert t[0] >= 0 and t[-1] <= duration + dt
        if field == 'spectrum_db':
            assert axis[0] > 0 and axis[-1] <= RATE / 2
        else:
            assert axis[0] > 0
        matrices[field] = {'shape': list(a.shape), 'time_range': [float(t[0]), float(t[-1])],
                           'axis_range': [float(axis[0]), float(axis[-1])]}

    similarity = np.asarray(z['structure_similarity'], float)
    st = np.asarray(z['structure_time'], float)
    assert similarity.shape == (len(st), len(st)) and np.isfinite(similarity).all()
    assert np.all(np.diff(st) > 0) and st[0] >= 0 and st[-1] <= duration + dt
    symmetry_error = float(np.max(np.abs(similarity - similarity.T)))
    assert symmetry_error < 1e-5
    assert similarity.min() >= -1 - 1e-5 and similarity.max() <= 1 + 1e-5
    onsets = np.asarray(z['onsets_time'], float)
    strengths = np.asarray(z['onsets_strength'], float)
    assert onsets.shape == strengths.shape and np.isfinite(onsets).all() and np.isfinite(strengths).all()
    assert np.all(np.diff(onsets) > 0) and onsets.min() >= 0 and onsets.max() < duration
    assert strengths.min() >= 0

    bounded_checks = []
    for i, key in enumerate(keys):
        x = values[valid[:, i], i]
        if not len(x):
            continue
        d = definitions[key]
        bounds = d.get('valid_range')
        if bounds and len(bounds) == 2:
            lower, upper = bounds
            if lower is not None:
                assert x.min() >= float(lower) - 1e-5, (key, x.min(), lower)
            if upper is not None:
                assert x.max() <= float(upper) + 1e-5, (key, x.max(), upper)
            bounded_checks.append(key)
        lowkey = key.lower()
        if 'correlation' in lowkey or lowkey in ['stereo_balance', 'balance']:
            assert x.min() >= -1.00001 and x.max() <= 1.00001, (key, x.min(), x.max())
        if any(word in lowkey for word in ['flatness', 'side_fraction', 'side_energy_fraction']):
            assert x.min() >= -1e-6 and x.max() <= 1.00001, (key, x.min(), x.max())
        if 'crest' in lowkey and 'db' in lowkey:
            assert x.min() >= -1e-4, (key, x.min())

    clip_start = float(meta.get('excerpt_start', 62.7744))
    clip_end = float(meta.get('excerpt_end', 78.399648))
    assert 0 <= clip_start < clip_end <= duration
    clip = (times >= clip_start) & (times < clip_end)
    ranges = {}
    for i, key in enumerate(keys):
        full = values[valid[:, i], i]
        short = values[valid[:, i] & clip, i]
        ranges[key] = {
            'valid_fraction_full': float(valid[:, i].mean()),
            'valid_fraction_clip': float(valid[clip, i].mean()),
            'full_min_max': [float(full.min()), float(full.max())] if len(full) else None,
            'clip_min_max': [float(short.min()), float(short.max())] if len(short) else None,
            'full_p05_p95': [float(x) for x in np.quantile(full, [.05, .95])] if len(full) else None,
            'clip_p05_p95': [float(x) for x in np.quantile(short, [.05, .95])] if len(short) else None,
        }
    return {'status': 'passed', 'source_audio_sha256': source_hash,
            'features_sha256': sha256(features), 'catalog_sha256': sha256(catalog),
            'decoded_samples': len(decoded), 'decoded_sample_rate': RATE, 'decoded_duration': duration,
            'frames': n, 'scalar_count': k, 'sample_spacing_seconds': dt,
            'time_range': [float(times[0]), float(times[-1])],
            'finite_raw_values': True, 'explicit_scalar_validity': True,
            'catalog_matches_all_scalars': True, 'band_share_sum_range': [float(share_sums.min()), float(share_sums.max())],
            'cross_descriptor_identities': identities, 'quiet_chroma_hidden': True,
            'declared_authored_grid_and_A_B_disabled': True,
            'structure_symmetry_max_error': symmetry_error, 'matrices': matrices,
            'onset_candidates': len(onsets), 'catalog_bounded_checks': bounded_checks,
            'ranges': ranges,
            'scope': 'Numeric/timebase/physical consistency; not a verified transcription or calibrated model-confidence test.'}


def alignment_windows(actual, reference, start, duration, positions=None):
    output = []
    window = RATE
    halo = round(.075 * RATE)
    anchor = round(start * RATE)
    # Avoid initial encoder padding/very short tail. Five distributed windows
    # also include changing instrumentation rather than a single repeated bar.
    if positions is None:
        positions = np.linspace(.35, max(.35, duration - 1.35), 5)
    for at in positions:
        offset = round(float(at) * RATE)
        x = actual[offset:offset + window].astype(np.float64)
        origin = anchor + offset - halo
        y = reference[origin:origin + window + 2 * halo].astype(np.float64)
        if len(x) != window or len(y) != window + 2 * halo:
            continue
        x -= x.mean()
        if np.mean(x * x) < 1e-9:
            output.append({'excerpt_seconds': float(at), 'status': 'quiet window skipped'})
            continue
        sums = np.r_[0., np.cumsum(y)]
        squares = np.r_[0., np.cumsum(y * y)]
        local = squares[window:] - squares[:-window] - (sums[window:] - sums[:-window]) ** 2 / window
        c = correlate(y, x, 'valid', method='fft') / np.sqrt(np.maximum(local, 1e-30) * np.sum(x * x))
        best = int(np.argmax(c)); lag = best - halo
        assert abs(lag) <= 3 and c[best] > .965, (at, lag, c[best])
        output.append({'excerpt_seconds': float(at), 'status': 'passed',
                       'lag_samples': lag, 'correlation': float(c[best])})
    assert sum(c['status'] == 'passed' for c in output) >= 3
    return output


def validate_video(video, source, start, end, fps=None, expected_frames=None, repeats=1):
    probe = json.loads(run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', str(video)]))
    v = next(s for s in probe['streams'] if s['codec_type'] == 'video')
    a = next(s for s in probe['streams'] if s['codec_type'] == 'audio')
    actual_fps = float(Fraction(v['r_frame_rate']))
    if fps is not None:
        assert abs(actual_fps - fps) < 1e-6
    fps = actual_fps
    count = int(v['nb_frames'])
    segment_frames = math.ceil((end - start) * fps - 1e-7)
    expected = expected_frames or segment_frames * repeats
    assert count == expected, (count, expected)
    assert int(a['sample_rate']) == RATE and int(a['channels']) == 2
    assert abs(float(v.get('start_time', 0))) < 1e-8 and abs(float(a.get('start_time', 0))) < 1e-8
    assert abs(float(v['duration']) - count / fps) < 1e-5
    assert abs(float(a['duration']) - count / fps) < max(.025, 1 / fps + .003)
    frames = json.loads(run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_frames',
                    '-show_entries', 'frame=best_effort_timestamp_time', '-of', 'json', str(video)]))['frames']
    pts = np.array([float(x['best_effort_timestamp_time']) for x in frames])
    assert len(pts) == count
    pts_error = float(np.max(np.abs(pts - np.arange(count) / fps)))
    assert pts_error < 1e-6
    actual = decode_audio(video)
    if repeats == 1:
        reference = decode_audio(source)
        checks = alignment_windows(actual, reference, start, end - start)
    else:
        segment_samples = round(segment_frames / fps * RATE)
        af = f'atrim=start={start}:end={end},asetpts=PTS-STARTPTS,apad,atrim=end_sample={segment_samples}'
        raw = run(['ffmpeg', '-v', 'error', '-threads', '1', '-i', str(source),
                   '-af', af, '-ac', '1', '-ar', str(RATE), '-f', 'f32le', 'pipe:1'])
        block = np.frombuffer(raw, '<f4')
        assert len(block) == segment_samples
        reference = np.tile(block, repeats)
        positions = [j * segment_frames / fps + .35 for j in range(repeats)]
        checks = alignment_windows(actual, reference, 0, count / fps, positions)
    # Sample at two frames/second to keep full-track verification inexpensive.
    raw = run(['ffmpeg', '-v', 'error', '-threads', '2', '-i', str(video), '-an',
               '-vf', 'fps=2,scale=160:100', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'])
    images = np.frombuffer(raw, np.uint8).reshape(-1, 100, 160, 3)
    spread = images.std(axis=(1, 2, 3))
    change = np.abs(np.diff(images.astype(np.float32), axis=0)).mean(axis=(1, 2, 3))
    assert spread.min() > 5 and change.min() > 0
    return {'status': 'passed', 'video': str(Path(video).resolve()), 'video_sha256': sha256(video),
            'frames': count, 'fps': fps, 'dimensions': [v['width'], v['height']],
            'source_start': start, 'source_end': end, 'encoded_duration': float(v['duration']),
            'source_excerpt_repeats': repeats,
            'display_pts_max_error_seconds': pts_error, 'audio_alignment_windows': checks,
            'sampled_frames_nonblank': True, 'sampled_frames_change': True,
            'scope': 'Encoded clock, source-audio alignment and sampled display integrity; chart values require separate correspondence checks.'}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--features', type=Path)
    p.add_argument('--catalog', type=Path)
    p.add_argument('--source', type=Path, default=ROOT.parent / 'upload/02 Aerodynamic.mp3')
    p.add_argument('--video', type=Path)
    p.add_argument('--start', type=float, default=62.7744)
    p.add_argument('--end', type=float, default=78.399648)
    p.add_argument('--fps', type=float)
    p.add_argument('--frames', type=int)
    p.add_argument('--repeats', type=int, default=1)
    p.add_argument('--out', type=Path, required=True)
    a = p.parse_args()
    if a.video:
        receipt = validate_video(a.video, a.source, a.start, a.end, a.fps, a.frames, a.repeats)
    else:
        if not a.features or not a.catalog:
            p.error('Data validation requires --features and --catalog')
        receipt = validate_features(a.features, a.catalog, a.source)
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(json.dumps(receipt, indent=2, allow_nan=False) + '\n')
    print(json.dumps({key: value for key, value in receipt.items() if key != 'ranges'}, indent=2))


if __name__ == '__main__':
    main()
