const OFFSCREEN_URL = "offscreen.html";

async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)] });
  if (!contexts.length) await chrome.offscreen.createDocument({ url: OFFSCREEN_URL, reasons: ["USER_MEDIA", "AUDIO_PLAYBACK"], justification: "Capture and transpose the active tab's audio for the user." });
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  (async () => {
    if (message.type === "START_CAPTURE") {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab?.id) throw new Error("No active tab was found.");
      await ensureOffscreen();
      const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
      const result = await chrome.runtime.sendMessage({ target: "offscreen", type: "START_AUDIO", streamId, shift: message.shift ?? 0 });
      respond(result);
    } else if (message.type === "STOP_CAPTURE") {
      const result = await chrome.runtime.sendMessage({ target: "offscreen", type: "STOP_AUDIO" });
      respond(result);
    } else if (message.type === "SET_SHIFT") {
      const result = await chrome.runtime.sendMessage({ target: "offscreen", type: "SET_SHIFT", shift: message.shift });
      respond(result);
    } else if (message.type === "GET_AUDIO_STATUS") {
      const result = await chrome.runtime.sendMessage({ target: "offscreen", type: "GET_AUDIO_STATUS" });
      respond(result);
    }
  })().catch(error => respond({ error: error.message }));
  return true;
});
