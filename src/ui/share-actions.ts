/**
 * Puts the PNG on the clipboard. Takes the blob as a promise so Chrome keeps
 * the click's user activation while the image is still rendering.
 */
export async function copyPng(blob: Promise<Blob>): Promise<void> {
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}
