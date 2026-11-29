const OFFSCREEN_URL = "offscreen.html";
let captureQueue = Promise.resolve();

async function ensureOffscreen() {
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"], documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)] });
  if (!contexts.length) await chrome.offscreen.createDocument({ url: OFFSCREEN_URL, reasons: ["USER_MEDIA", "AUDIO_PLAYBACK"], justification: "Capture and transpose the active tab's audio for the user." });
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  const operation = async () => {
    if (message.type === "START_CAPTURE") {
      if (!chrome.tabCapture?.getMediaStreamId || !chrome.offscreen) {
        const url = new URL(chrome.runtime.getURL("popup.html"));
        url.searchParams.set("capture", "display");
        url.searchParams.set("shift", String(message.shift ?? 0));
        await chrome.tabs.create({ url: url.href });
        return { ok: true, capturePage: true };
      }
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab?.id) throw new Error("No active tab was found.");
      await ensureOffscreen();
      // Release our previous stream before asking Chrome for a new stream ID.
      // Chrome rejects getMediaStreamId while this tab still has an active capture.
      await chrome.runtime.sendMessage({ target: "offscreen", type: "STOP_AUDIO" });
      await waitForCaptureToStop(tab.id);
      const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
      const result = await chrome.runtime.sendMessage({ target: "offscreen", type: "START_AUDIO", streamId, shift: message.shift ?? 0 });
      if (result?.error) throw new Error(result.error);
      return result;
    } else if (message.type === "STOP_CAPTURE") {
      if (!chrome.offscreen) return { ok: true };
      return await chrome.runtime.sendMessage({ target: "offscreen", type: "STOP_AUDIO" });
    } else if (message.type === "SET_SHIFT") {
      if (!chrome.offscreen) return { ok: true };
      return await chrome.runtime.sendMessage({ target: "offscreen", type: "SET_SHIFT", shift: message.shift });
    } else if (message.type === "GET_AUDIO_STATUS") {
      if (!chrome.offscreen) return { active: false };
      return await chrome.runtime.sendMessage({ target: "offscreen", type: "GET_AUDIO_STATUS" });
    }
    return { ok: true };
  };
  const queuedOperation = captureQueue.then(operation, operation);
  captureQueue = queuedOperation.catch(() => {});
  queuedOperation.then(respond, error => respond({ error: error.message }));
  return true;
});

async function waitForCaptureToStop(tabId) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const captures = await chrome.tabCapture.getCapturedTabs();
    if (!captures.some(capture => capture.tabId === tabId && capture.status !== "stopped" && capture.status !== "error")) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("This tab still has an active audio capture. Stop the other capture, or reload the extension and try again.");
}
