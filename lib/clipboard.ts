/**
 * Copy text that is only known after an async call (e.g. a fetch).
 *
 * Safari (iOS and macOS) rejects `clipboard.writeText` once the click's user
 * gesture has been spent on an `await`. Handing `ClipboardItem` a promise
 * keeps the gesture, so try that first and fall back to `writeText`.
 * Call this synchronously from the click handler.
 */
export async function copyTextAsync(getText: () => Promise<string>) {
  const textPromise = getText();

  if (
    typeof ClipboardItem !== "undefined" &&
    typeof navigator.clipboard?.write === "function"
  ) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/plain": textPromise.then(
            (t) => new Blob([t], { type: "text/plain" }),
          ),
        }),
      ]);
      return;
    } catch {
      // Older Chromium without promise support in ClipboardItem — fall through.
    }
  }

  await navigator.clipboard.writeText(await textPromise);
}
