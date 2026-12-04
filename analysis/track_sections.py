"""Index candidate sections and export clip inputs from Music Measure Lab."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from scipy.signal import find_peaks


SECTION_METRICS = {
    "rms_dbfs": "median_rms_dbfs",
    "attack_rate_1s": "median_attacks_per_s",
    "centroid_hz": "median_centroid_hz",
    "harmonic_change_1s": "median_harmonic_change",
}


def detect_boundaries(features):
    times = features["structure_time"]
    similarity = features["structure_similarity"]
    valid = features["structure_valid"]
    if len(times) < 2:
        return []
    step = float(np.median(np.diff(times)))
    window = round(4 / step)
    novelty = np.zeros(len(times))
    for i in range(window, len(times) - window):
        left = np.flatnonzero(valid[i - window:i]) + i - window
        right = np.flatnonzero(valid[i:i + window]) + i
        if min(len(left), len(right)) < window * 0.75:
            continue
        within = (similarity[np.ix_(left, left)].mean()
                  + similarity[np.ix_(right, right)].mean()) / 2
        novelty[i] = max(0.0, within - similarity[np.ix_(left, right)].mean())
    peaks, _ = find_peaks(
        novelty, distance=round(9 / step), prominence=0.06, height=0.10
    )
    return [(float(times[i]), round(float(novelty[i]), 4)) for i in peaks]


def section_metrics(features, start, end):
    times = features["time"]
    in_section = (times >= start) & (times < end)
    values = features["scalar_values"]
    valid = features["scalar_valid"]
    columns = {key: i for i, key in enumerate(features["scalar_keys"])}
    result = {}
    for key, label in SECTION_METRICS.items():
        index = columns[key]
        observations = values[in_section & valid[:, index], index]
        result[label] = round(float(np.median(observations)), 3) if observations.size else None
    return result


def make_index(features, metadata, features_sha256):
    duration = metadata["duration"]
    boundaries = [(0.0, None)]
    boundaries.extend(
        (time, score) for time, score in detect_boundaries(features)
        if 4 <= time <= duration - 4
    )
    ends = [time for time, _ in boundaries[1:]] + [duration]
    sections = [
        {
            "id": f"section-{i:02}",
            "source_start": start,
            "source_end": end,
            "boundary_novelty": score,
            **section_metrics(features, start, end),
        }
        for i, ((start, score), end) in enumerate(zip(boundaries, ends), start=1)
    ]
    return {
        "schema_version": 1,
        "source_audio_sha256": metadata["source_sha256"],
        "features_sha256": features_sha256,
        "duration": duration,
        "boundary_status": "candidates_for_listening_review",
        "method": {
            "input": "Music Measure Lab chroma/log-spectrum self-similarity",
            "window_s": 4,
            "min_spacing_s": 9,
            "min_novelty": 0.10,
            "min_prominence": 0.06,
        },
        "sections": sections,
    }


def make_clip(features, start, end, fps):
    """Sample on the source clock and preserve invalid measurements as null."""
    times = features["time"]
    frames = start + np.arange(int(np.ceil((end - start) * fps))) / fps
    frames = frames[frames < end]
    right = np.searchsorted(times, frames, side="left").clip(0, len(times) - 1)
    left = (right - 1).clip(0)
    indices = np.where(abs(frames - times[left]) <= abs(frames - times[right]), left, right)
    keys = features["scalar_keys"].tolist()
    values = features["scalar_values"][indices].astype(object)
    values[~features["scalar_valid"][indices]] = None
    attacks = features["onsets_time"]
    attack_mask = (attacks >= start) & (attacks < end)
    clip = {
        "source_start": start,
        "source_end": end,
        "fps": fps,
        "scalar_keys": keys,
        "frame_source_times": frames.tolist(),
        "scalar_values": values.tolist(),
        "attacks": [
            {"source_time": float(time), "strength": float(strength)}
            for time, strength in zip(attacks[attack_mask], features["onsets_strength"][attack_mask])
        ],
    }
    if "excerpt_pitch_time" in features:
        pitch_mask = ((features["excerpt_pitch_time"] < end)
                      & (features["excerpt_pitch_end"] > start))
        fields = {
            "source_time": "excerpt_pitch_time",
            "source_end": "excerpt_pitch_end",
            "folded_midi": "excerpt_pitch_midi",
            "pitch_class_confidence": "excerpt_pitch_confidence",
            "octave_confidence": "excerpt_octave_confidence",
        }
        clip["excerpt_pitch_estimates"] = [
            dict(zip(fields, row))
            for row in zip(*(features[key][pitch_mask].tolist() for key in fields.values()))
        ]
    return clip


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--features", required=True, type=Path)
    parser.add_argument("--catalog", required=True, type=Path)
    parser.add_argument("--out", required=True, type=Path)
    choice = parser.add_mutually_exclusive_group()
    choice.add_argument("--section", help="Export the selected section as a clip")
    choice.add_argument("--clip", help="Export a named clip from --clips")
    choice.add_argument("--range", nargs=2, metavar=("START", "END"), type=float,
                        help="Export a custom clip in source seconds")
    parser.add_argument("--fps", type=int, default=30)
    parser.add_argument("--clips", type=Path, help="Track-specific clip registry")
    args = parser.parse_args()
    metadata = json.loads(args.catalog.read_text())["metadata"]

    with args.features.open("rb") as source:
        digest = hashlib.file_digest(source, "sha256").hexdigest()
        source.seek(0)
        with np.load(source, allow_pickle=False) as archive:
            features = {key: archive[key] for key in archive.files}
    result = make_index(features, metadata, digest)
    if args.section or args.clip or args.range:
        bounds = args.range
        clip_details = {}
        if args.section:
            selected = next((s for s in result["sections"] if s["id"] == args.section), None)
            if selected is None:
                parser.error(f"unknown section: {args.section}")
            bounds = selected["source_start"], selected["source_end"]
            clip_details = {"section_id": args.section}
        if args.clip:
            if not args.clips:
                parser.error("--clip requires --clips")
            registry = json.loads(args.clips.read_text())
            if registry["source_audio_sha256"] != metadata["source_sha256"]:
                parser.error("clip registry belongs to another recording")
            selected = registry["clips"].get(args.clip)
            if selected is None:
                parser.error(f"unknown clip: {args.clip}")
            bounds = selected["source_start"], selected["source_end"]
            clip_details = {"clip_id": args.clip, "label": selected["label"]}
        start, end = bounds
        if not 0 <= start < end <= metadata["duration"] or args.fps < 1:
            parser.error("clip must be inside the recording and fps must be positive")
        result = {
            "schema_version": 1,
            "source_audio_sha256": metadata["source_sha256"],
            "features_sha256": digest,
            **clip_details,
            **make_clip(features, start, end, args.fps),
        }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
