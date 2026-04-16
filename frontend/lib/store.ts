import { create } from "zustand";

import { PhotoItem } from "@/lib/api";

interface PhotoStore {
  photos: PhotoItem[];
  setPhotos: (photos: PhotoItem[]) => void;
  appendPhotos: (photos: PhotoItem[]) => void;
  clearPhotos: () => void;
}

export const usePhotoStore = create<PhotoStore>((set) => ({
  photos: [],
  setPhotos: (photos) => set({ photos }),
  appendPhotos: (photos) =>
    set((state) => {
      const existingIds = new Set(state.photos.map((photo) => photo.photo_id));
      const uniqueIncoming = photos.filter((photo) => !existingIds.has(photo.photo_id));
      return { photos: [...uniqueIncoming, ...state.photos] };
    }),
  clearPhotos: () => set({ photos: [] }),
}));
