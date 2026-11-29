# Live Key Shift

A minimal Manifest V3 Chrome extension that captures audio from the active tab, estimates its musical key, shifts pitch while keeping playback duration approximately constant, and plays the processed audio back through the device.

## Load it in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select this directory.
3. Open a tab with audio, click the extension, and choose **Start listening**.
4. Use the slider to shift the live audio by up to one octave in either direction. Stop listening to end capture.

The first key estimate is emitted after roughly 2.5 seconds of audio. Estimates then update as new audio arrives. Key detection uses an FFT chromagram and Krumhansl-Schmuckler major/minor profiles. Use the semitone slider or click a piano key to choose a target root; the detected root is highlighted, and the chords panel shows a bass-informed template match and its transposed name. Chord templates include triads, power, suspended, sixth, seventh, and ninth chords; labels remain rough live estimates. The pitch shifter is a lightweight delay-line implementation intended as a functional prototype; larger shifts and percussive material can sound rough. Audio processing adds a short buffer delay.

The extension only captures the active tab after the user clicks **Start listening**. It requires a current Chrome version with the Offscreen Documents and AudioWorklet APIs.
