let context;
let stream;
let processor;
let latestAnalysis = null;

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.target !== "offscreen") return;
  (async () => {
    if (message.type === "START_AUDIO") await startAudio(message.streamId, message.shift);
    if (message.type === "STOP_AUDIO") await stopAudio();
    if (message.type === "SET_SHIFT" && processor) processor.port.postMessage({ type: "shift", semitones: message.shift });
    if (message.type === "GET_AUDIO_STATUS") return { active: Boolean(stream?.active), ...(latestAnalysis ?? {}) };
    return { ok: true };
  })().then(respond).catch(error => respond({ error: error.message }));
  return true;
});

async function startAudio(streamId, shift) {
  await stopAudio();
  stream = await navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } }, video: false });
  context = new AudioContext({ latencyHint: "interactive" });
  await context.audioWorklet.addModule("audio-processor.js");
  const source = context.createMediaStreamSource(stream);
  processor = new AudioWorkletNode(context, "live-key-shift", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] });
  processor.port.onmessage = event => {
    if (event.data.type === "key") {
      latestAnalysis = { key: event.data.key, root: event.data.root, chord: event.data.chord };
      chrome.runtime.sendMessage({ type: "KEY_UPDATE", ...latestAnalysis }).catch(() => {});
    }
  };
  processor.port.postMessage({ type: "shift", semitones: shift });
  source.connect(processor).connect(context.destination);
  await context.resume();
}

async function stopAudio() {
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null;
  if (processor) { processor.disconnect(); processor = null; }
  if (context) {
    const previousContext = context;
    context = null;
    await previousContext.close().catch(() => {});
  }
  latestAnalysis = null;
}
