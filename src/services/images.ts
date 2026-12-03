/** Reads an uploaded image and shrinks it so it fits comfortably in browser storage. */
export async function imageFileToDataUrl(file: File, maxWidth = 700): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Choose a PNG or JPG image.");
  if (file.size > 5 * 1024 * 1024) throw new Error("That image is larger than 5 MB.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/png");
}
