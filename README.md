# Live Key Shift

A Manifest V3 browser extension that estimates a tab's musical key, shifts pitch while keeping playback duration approximately constant, and plays processed audio through the device.

## Load in a Chromium browser

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select this directory.
3. Open a tab with audio, click the extension, and choose **Start listening**.
4. Use the slider to shift the live audio by up to one octave in either direction. Stop listening to end capture.

The first key estimate is emitted after roughly 2.5 seconds of audio. Estimates then update as new audio arrives. Key detection combines a rolling FFT chromagram with recent chord estimates and Krumhansl-Schmuckler major/minor profiles; a new key must persist across several updates before the highlighted root changes. Use the semitone slider or click a piano key to choose a target root; the detected root is highlighted, and the chords panel shows a bass-informed template match and its transposed name. Chord templates include triads, power, suspended, sixth, seventh, and ninth chords. Key and chord labels are estimates and can still be wrong for ambiguous, noisy, or non-tonal audio. The pitch shifter is a lightweight delay-line implementation intended as a functional prototype; larger shifts and percussive material can sound rough. Audio processing adds a short buffer delay.

## Firefox

Load the unpacked extension from `about:debugging#/runtime/this-firefox`. Firefox does not provide Chromium's tab-audio capture and offscreen APIs, so listening opens a dedicated capture page. Click **Choose tab to share**, select the tab, and enable audio sharing if offered. Firefox and operating-system support varies: the selected source may provide no audio, and the original audio may continue playing alongside the processed audio.

The extension only starts capture after the user initiates it. AudioWorklet support is required.
