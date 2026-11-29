const PITCHES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const toggle = document.querySelector("#toggle");
const shift = document.querySelector("#shift");
const shiftValue = document.querySelector("#shift-value");
const keyLabel = document.querySelector("#key");
const hint = document.querySelector("#hint");
const targetHint = document.querySelector("#target-hint");
const detectedChordLabel = document.querySelector("#detected-chord");
const shiftedChordLabel = document.querySelector("#shifted-chord");
const errorLabel = document.querySelector("#error");
const pianoKeys = [...document.querySelectorAll("[data-pitch]")];
let active = false;
let detectedRoot = null;
let detectedChord = null;

function updateShiftLabel() {
  const value = Number(shift.value);
  shiftValue.textContent = `${value > 0 ? "+" : ""}${value} ${Math.abs(value) === 1 ? "semitone" : "semitones"}`;
  renderTarget();
  renderChords();
}

function updateAnalysis(result) {
  if (!result) return;
  if (result.key) {
    keyLabel.textContent = result.key;
    hint.textContent = "Estimated from the latest few seconds.";
  }
  if (Number.isInteger(result.root)) detectedRoot = result.root;
  if (result.chord) detectedChord = result.chord;
  renderTarget();
  renderChords();
}

function renderTarget() {
  const selected = detectedRoot === null ? null : (detectedRoot + Number(shift.value) + 12) % 12;
  for (const key of pianoKeys) {
    const pitch = Number(key.dataset.pitch);
    key.classList.toggle("current-root", pitch === detectedRoot);
    key.classList.toggle("selected-target", pitch === selected);
    key.setAttribute("aria-pressed", String(pitch === selected));
  }
  if (detectedRoot === null) {
    targetHint.textContent = "Start listening to detect a root key.";
  } else {
    targetHint.textContent = `Root: ${PITCHES[detectedRoot]} · Target: ${PITCHES[selected]} · ${formatShift(Number(shift.value))}`;
  }
}

function formatShift(value) {
  return `${value > 0 ? "+" : ""}${value} ${Math.abs(value) === 1 ? "semitone" : "semitones"}`;
}

function renderChords() {
  if (!detectedChord) {
    detectedChordLabel.textContent = "—";
    shiftedChordLabel.textContent = "—";
    return;
  }
  detectedChordLabel.textContent = chordName(detectedChord);
  shiftedChordLabel.textContent = chordName({ ...detectedChord, root: (detectedChord.root + Number(shift.value) + 12) % 12 });
}

function chordName(chord) {
  const suffix = {
    major: "",
    minor: "m",
    diminished: "dim",
    augmented: "aug",
    sus2: "sus2",
    sus4: "sus4",
    power: "5",
    sixth: "6",
    "minor-sixth": "m6",
    "dominant-seventh": "7",
    "major-seventh": "maj7",
    "minor-seventh": "m7",
    "diminished-seventh": "dim7",
    "half-diminished-seventh": "m7♭5",
    "minor-major-seventh": "m(maj7)",
    "seventh-flat-five": "7♭5",
    "seventh-sharp-five": "7♯5",
    add9: "add9",
    "dominant-ninth": "9",
    "major-ninth": "maj9",
    "minor-ninth": "m9"
  }[chord.quality] ?? "";
  return `${PITCHES[chord.root]}${suffix}`;
}

updateShiftLabel();

send({ type: "GET_AUDIO_STATUS" }).then(status => {
  if (status?.active) {
    setActive(true);
    if (status.key) updateAnalysis(status);
    else { keyLabel.textContent = "Listening…"; hint.textContent = "Finding a stable key."; }
  }
});

toggle.addEventListener("click", async () => {
  errorLabel.textContent = "";
  if (active) {
    await send({ type: "STOP_CAPTURE" });
    setActive(false);
    return;
  }
  const result = await send({ type: "START_CAPTURE", shift: Number(shift.value) });
  if (result?.error) { errorLabel.textContent = result.error; return; }
  keyLabel.textContent = "Listening…";
  hint.textContent = "Finding a stable key.";
  setActive(true);
});

shift.addEventListener("input", async () => {
  updateShiftLabel();
  if (active) await send({ type: "SET_SHIFT", shift: Number(shift.value) });
});

for (const key of pianoKeys) {
  key.addEventListener("click", async () => {
    if (detectedRoot === null) {
      targetHint.textContent = "Wait for key detection before choosing a target.";
      return;
    }
    const target = Number(key.dataset.pitch);
    let semitones = (target - detectedRoot + 12) % 12;
    if (semitones > 6) semitones -= 12;
    shift.value = String(semitones);
    updateShiftLabel();
    if (active) await send({ type: "SET_SHIFT", shift: semitones });
  });
}

chrome.runtime.onMessage.addListener(message => {
  if (message.type === "KEY_UPDATE") updateAnalysis(message);
});

async function send(message) {
  try { return await chrome.runtime.sendMessage(message); }
  catch (error) { errorLabel.textContent = error.message; return { error: error.message }; }
}

function setActive(value) {
  active = value;
  toggle.textContent = value ? "Stop listening" : "Start listening";
  toggle.classList.toggle("active", value);
  if (!value) {
    keyLabel.textContent = "Waiting for audio";
    hint.textContent = "Analysis usually takes a few seconds.";
    detectedRoot = null;
    detectedChord = null;
    updateShiftLabel();
  }
}
