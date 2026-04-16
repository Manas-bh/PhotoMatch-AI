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
      reject(new Error(`Could not decode image for local color grading: ${String(e)}`));
    };

    img.src = url;
  });
}
