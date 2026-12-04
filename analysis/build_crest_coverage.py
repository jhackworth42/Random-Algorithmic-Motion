"""Report where Crest's lead cues cover measured changes in the Aerodynamic mix."""

import argparse
import json
import hashlib
from pathlib import Path

import numpy as np


PITCH_NAMES = ("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B")
DELTAS = {"rms_dbfs": "level_db", "centroid_hz": "brightness_hz",
          "harmonic_change_1s": "harmonic_change"}


def build_coverage(features, index, score, cues):
    audio_hash = index["source_audio_sha256"]
    if not (audio_hash == score["source_audio_sha256"] == cues["source_audio_sha256"]):
        raise ValueError("Measurements, Crest score and cues must use the same recording")
    if abs(index["duration"] - cues["dur"]) > 0.05:
        raise ValueError("Crest cue duration does not match the measurements")

    times = features["time"]
    keys = list(features["scalar_keys"])
    values = features["scalar_values"]
    valid = features["scalar_valid"]
    attacks = features["onsets_time"]
    strengths = features["onsets_strength"]
    lead_times = np.array([time for time, _ in cues["leadNotes"]])

    def median(start, end, key):
        col = keys.index(key)
        chosen = values[(times >= start) & (times < end) & valid[:, col], col]
        return None if not len(chosen) else float(np.median(chosen))

    def chroma_after(time):
        # Chroma is a property of the whole mix. This is a color hint, not a lead note.
        rows = features["chroma"][(times >= time + 0.03) & (times < time + 0.095)
                                  & features["valid_audio"]]
        if not len(rows):
            return None, 0.0
        chroma = rows.mean(axis=0)
        second, top = np.argsort(chroma)[-2:]
        margin = float(chroma[top] - chroma[second])
        return (PITCH_NAMES[top] if margin >= 0.035 else None), round(margin, 3)

    # Include the beginnings of both maps. Close boundaries become one review point.
    candidates = [(row[0], row[1], "crest") for row in cues["sections"]]
    candidates += [(row["source_start"], row["id"], "lab") for row in index["sections"][1:]]
    candidates.sort()
    points = []
    for sec, label, source in candidates:
        if points and sec - points[-1]["time"] <= 0.8:
            points[-1]["evidence"][source] = sec
            if source == "crest":
                points[-1].update(time=sec, label=label)
        else:
            points.append({"time": sec, "label": label, "evidence": {source: sec}})

    # Only audition mixed-source attacks in specifically identified windows. The
    # solo keeps its existing Crest lead and no inferred attacks are added to it.
    auditions = [(15.91, 23.72, "Entrance riff"),
                 (148.75, 156.55, "Late texture shift"),
                 (170.5, 178.3, "Outro pickup and return")]
    windows = []
    for start, end, label in auditions:
        events = []
        in_window = (attacks >= start) & (attacks < end)
        local_strengths = strengths[in_window]
        if local_strengths.size:
            threshold, reference = np.quantile(local_strengths, [0.42, 0.92]).clip(1e-6)
            for time, strength in zip(attacks[in_window], local_strengths):
                if strength >= threshold:
                    pitch, margin = chroma_after(float(time))
                    events.append([round(float(time), 3), round(min(1, float(strength) / reference), 3),
                                   pitch, margin])
        windows.append({"start": start, "end": end, "label": label, "events": events})

    for point in points:
        t = point["time"]
        point["attacks_next_4s"] = int(np.count_nonzero((attacks >= t) & (attacks < t + 4)))
        point["crest_lead_next_4s"] = int(np.count_nonzero((lead_times >= t) & (lead_times < t + 4)))
        deltas = {}
        for key, label in DELTAS.items():
            before, after = median(t - 4, t, key) if t >= 4 else None, median(t, t + 4, key)
            deltas[label] = None if before is None or after is None else round(after - before, 3)
        point["lab_change_next_vs_previous_4s"] = deltas

    return {"schema_version": 1, "source_audio_sha256": audio_hash,
            "features_sha256": index["features_sha256"],
            "points": points, "auditions": windows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("features", "index", "score", "cues", "out"):
        parser.add_argument(f"--{flag}", required=True, type=Path)
    args = parser.parse_args()
    index, score, cues = (json.loads(path.read_text()) for path in (args.index, args.score, args.cues))
    with args.features.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != index["features_sha256"]:
            parser.error("feature archive differs from the section index. Regenerate the index from this archive")
    with np.load(args.features, allow_pickle=False) as features:
        report = build_coverage(features, index, score, cues)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
