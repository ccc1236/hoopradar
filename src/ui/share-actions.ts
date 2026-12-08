/**
 * Puts the PNG on the clipboard. Takes the blob as a promise so Chrome keeps
 * the click's user activation while the image is still rendering.
 */
export async function copyPng(blob: Promise<Blob>): Promise<void> {
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}

/** Downloads the PNG under `filename`. */
export function savePng(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  // Some browsers start the download after click() returns, so revoke later.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
