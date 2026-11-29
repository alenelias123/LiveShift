const toggle = document.querySelector("#toggle");
const shift = document.querySelector("#shift");
const shiftValue = document.querySelector("#shift-value");
const keyLabel = document.querySelector("#key");
const hint = document.querySelector("#hint");
const errorLabel = document.querySelector("#error");
let active = false;

function updateShiftLabel() {
  const value = Number(shift.value);
  shiftValue.textContent = `${value > 0 ? "+" : ""}${value} ${Math.abs(value) === 1 ? "semitone" : "semitones"}`;
}
updateShiftLabel();

send({ type: "GET_AUDIO_STATUS" }).then(status => {
  if (status?.active) {
    setActive(true);
    if (status.key) keyLabel.textContent = status.key;
    else { keyLabel.textContent = "Listening…"; hint.textContent = "Finding a stable key from live audio."; }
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
  hint.textContent = "Finding a stable key from live audio.";
  setActive(true);
});

shift.addEventListener("input", async () => {
  updateShiftLabel();
  if (active) await send({ type: "SET_SHIFT", shift: Number(shift.value) });
});

chrome.runtime.onMessage.addListener(message => {
  if (message.type === "KEY_UPDATE") {
    keyLabel.textContent = message.key || "Not enough tonal audio";
    hint.textContent = "Estimated from the latest few seconds.";
  }
});

async function send(message) {
  try { return await chrome.runtime.sendMessage(message); }
  catch (error) { errorLabel.textContent = error.message; return { error: error.message }; }
}

function setActive(value) {
  active = value;
  toggle.textContent = value ? "Stop listening" : "Start listening";
  toggle.classList.toggle("active", value);
  if (!value) { keyLabel.textContent = "Waiting for audio"; hint.textContent = "Analysis usually takes a few seconds."; }
}
