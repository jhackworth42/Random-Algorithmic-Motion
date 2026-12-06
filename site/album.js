"use strict";

(() => {
  const score = window.albumScore;
  if (!score) return;
  const { cues, pitches, leadTimes, note } = score;
  const get = id => document.getElementById(id);
  const beat = 60 / cues.bpm;
  const barLength = 4 * beat;
  const barInput = get("albumBar");
  barInput.max = cues.nbars;
  const seekInput = get("albumSeek");
  seekInput.max = cues.dur;
  seekInput.value = 0;
  seekInput.addEventListener("input", () => score.seek(seekInput.valueAsNumber));
  let lastFrame = -1;
  let lastBar = -1;
  const unique = notes => [...new Set(notes.filter(Number.isFinite))].map(note).join(" · ") || "—";

  function updateBar(index) {
    barInput.value = index + 1;
    const start = cues.t0 + index * barLength;
    const end = start + barLength;
    const bassStart = Math.ceil(start / pitches.step);
    const bassEnd = Math.ceil(end / pitches.step);
    get("albumBass").textContent = unique(pitches.bass.slice(bassStart, bassEnd));
    get("albumLead").textContent = unique(leadTimes.flatMap(([time], i) =>
      time >= start && time < end ? [pitches.lead[i]] : []));
    const chords = Array.from({ length: 4 }, (_, offset) => {
      const hasChords = cues.layers.Chords[index] > 0.05;
      const strengths = cues.harmony.w.map(row => Number(row[index * 4 + offset] || 0));
      const peak = Math.max(...strengths);
      const total = strengths.reduce((sum, value) => sum + value, 0);
      return hasChords && peak >= 3 && peak / total > 0.38
        ? cues.harmony.keys[strengths.indexOf(peak)] : "—";
    });
    get("albumChord").textContent = chords.every(chord => chord === chords[0])
      ? chords[0] : chords.join(" / ");
  }

  barInput.addEventListener("change", () => {
    const bar = Math.max(1, Math.min(cues.nbars, Math.round(barInput.valueAsNumber) || 1));
    score.seek(bar === 1 ? 0 : cues.t0 + (bar - 1) * barLength);
    barInput.value = bar;
  });

  const featureNames = { level: "Signal level", bass: "Bass energy", kick: "Kick activity", hat: "Hi-hat activity", mid: "Midrange", lead: "Lead energy" };
  const features = Object.entries(featureNames).map(([key, title]) => {
    const label = document.createElement("label");
    const meter = document.createElement("meter");
    meter.max = 9;
    label.append(title, meter);
    get("albumMeters").append(label);
    return [cues[key], meter];
  });
  window.albumTick = time => {
    seekInput.value = time;
    const index = Math.max(0, Math.min(cues.nbars - 1, Math.floor((time - cues.t0 + 1e-7) / barLength)));
    if (index !== lastBar) {
      lastBar = index;
      updateBar(index);
    }
    const frame = Math.floor(time * cues.fps / 3) * 3;
    if (frame !== lastFrame && !get("album-features").hidden) {
      lastFrame = frame;
      for (const [samples, meter] of features) meter.value = Number(samples[frame] || 0);
    }
  };

  const panels = [...document.querySelectorAll("[data-view]")];
  for (const button of panels) {
    button.addEventListener("click", () => {
      for (const tab of panels) {
        const active = tab === button;
        tab.setAttribute("aria-pressed", String(active));
        get("album-" + tab.dataset.view).hidden = !active;
      }
      window.dispatchEvent(new Event("resize"));
    });
  }

  const video = get("albumVideo");
  const status = get("srcnote");
  const defaultStatus = score.hasAudio
    ? "Reference recording loaded. You can also use a local audio or video file."
    : "The light show plays silently until you load the matching 3:32 recording. Media stays on this device.";
  const videoClear = get("albumVideoClear");
  let videoURL;
  const showControls = [get("play"), get("restart"), get("cinemaEnter"), get("watchLink")];
  status.textContent = defaultStatus;

  function clearVideo() {
    video.pause();
    video.hidden = videoClear.hidden = true;
    for (const control of showControls) control.hidden = false;
    video.removeAttribute("src");
    video.load();
    if (videoURL) URL.revokeObjectURL(videoURL);
    videoURL = undefined;
    status.textContent = score.hasAudio ? "Audio loaded · Aerodynamic cue map." : defaultStatus;
  }

  videoClear.addEventListener("click", clearVideo);
  video.addEventListener("error", () => {
    if (!videoURL) return;
    clearVideo();
    status.textContent = "This video could not be opened. Try a browser-supported MP4 or WebM.";
  });
  get("albumVideoFile").addEventListener("change", event => {
    const file = event.target.files?.[0];
    if (!file) return;
    clearVideo();
    score.pause();
    videoURL = URL.createObjectURL(file);
    video.src = videoURL;
    video.hidden = videoClear.hidden = false;
    for (const control of showControls) control.hidden = true;
    status.textContent = file.name + " · local video. The score below describes Aerodynamic.";
    event.target.value = "";
  });
  get("file").addEventListener("change", event => {
    if (event.target.files?.length && videoURL) clearVideo();
  }, true);
})();
