import imageCompression from "browser-image-compression";

export async function compressImage(file: File): Promise<File> {
  const compressedBlob = await imageCompression(file, {
    maxWidthOrHeight: 3000,
    useWebWorker: true,
    fileType: "image/jpeg",
    initialQuality: 0.8,
  });

  const baseName = file.name.replace(/\.[^/.]+$/, "");
  return new File([compressedBlob], `${baseName}.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now(),
  });
}
