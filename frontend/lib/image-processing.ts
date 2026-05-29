const RAW_EXTENSIONS = new Set([
  ".cr2", ".cr3", ".nef", ".arw", ".dng",
  ".raf", ".rw2", ".orf", ".srw", ".pef",
]);

/**
 * Browser-decodable image formats that can go through the Canvas pipeline.
 * DNG and some TIFF variants can be decoded by modern browsers.
 */
const BROWSER_DECODABLE_RAW = new Set([".dng"]);

export function isRawFormat(filename: string): boolean {
  const ext = filename.slice(filename.lastIndexOf(".")).toLowerCase();
  return RAW_EXTENSIONS.has(ext);
}

export function isBrowserDecodable(filename: string): boolean {
  const ext = filename.slice(filename.lastIndexOf(".")).toLowerCase();
  // Standard image formats are always decodable
  if ([".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".avif"].includes(ext)) {
    return true;
  }
  return BROWSER_DECODABLE_RAW.has(ext);
}

export async function processLocalColorGrading(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(url);

      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return reject(new Error("Unable to get canvas context"));
      }

      ctx.filter = "contrast(110%) saturate(120%) brightness(105%) sepia(10%)";
      ctx.drawImage(img, 0, 0);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            return reject(new Error("Canvas to Blob failed"));
          }
          const baseName = file.name.replace(/\.[^/.]+$/, "");
          const newFile = new File([blob], `${baseName}_graded.jpg`, {
            type: "image/jpeg",
          });
          resolve(newFile);
        },
        "image/jpeg",
        0.8,
      );
    };

    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
      if (isRawFormat(file.name) && !isBrowserDecodable(file.name)) {
        reject(
          new Error(
            `RAW format ${ext.toUpperCase()} is not supported in-browser. Please convert to JPG first.`,
          ),
        );
      } else {
        reject(new Error(`Could not decode image for local color grading: ${String(e)}`));
      }
    };

    img.src = url;
  });
}
