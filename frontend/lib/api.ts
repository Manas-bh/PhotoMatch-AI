import { getStoredAuthToken } from "@/lib/auth";

export interface EventItem {
  event_id: string;
  user_id: string;
  event_name: string;
  share_token: string;
  created_at: string;
  photo_count: number;
  face_count: number;
}

export interface PhotoItem {
  photo_id: string;
  event_id: string;
  image_url: string;
  thumbnail_url: string | null;
  created_at: string;
}

export interface UploadResponse {
  uploaded: PhotoItem[];
  queued_jobs: number;
}

export interface PhotoSearchResponse {
  photos: PhotoItem[];
}

export interface UserItem {
  user_id: string;
  email: string;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
}

export interface SearchScope {
  eventId?: string;
  shareToken?: string;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "/api";

function getAuthToken(): string | null {
  return getStoredAuthToken();
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  options: { auth?: boolean } = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const token = options.auth === false ? null : getAuthToken();
  if (token !== null) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let detail = "Request failed";
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) {
        detail = body.detail;
      }
    } catch {
      detail = await response.text();
    }
    throw new Error(detail);
  }

  return (await response.json()) as T;
}

export async function registerUser(
  email: string,
  password: string,
): Promise<UserItem> {
  return request<UserItem>(
    "/auth/register",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    },
    { auth: false },
  );
}

export async function loginUser(
  email: string,
  password: string,
): Promise<TokenResponse> {
  const body = new URLSearchParams({
    username: email,
    password,
  });

  return request<TokenResponse>(
    "/auth/login",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    },
    { auth: false },
  );
}

export async function createEvent(eventName: string): Promise<EventItem> {
  return request<EventItem>("/events", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ event_name: eventName }),
  });
}

export async function listEvents(): Promise<EventItem[]> {
  return request<EventItem[]>("/events");
}

export async function uploadPhotos(
  eventId: string,
  files: File[],
): Promise<UploadResponse> {
  const form = new FormData();
  form.append("event_id", eventId);
  files.forEach((file) => form.append("files", file));

  return request<UploadResponse>("/upload", {
    method: "POST",
    body: form,
  });
}

export async function listEventPhotos(eventId: string): Promise<PhotoItem[]> {
  return request<PhotoItem[]>(`/events/${eventId}/photos`);
}

function normalizeSearchScope(scope: SearchScope | string): SearchScope {
  if (typeof scope === "string") {
    return { eventId: scope };
  }
  return scope;
}

function appendSearchScope(form: FormData, scope: SearchScope | string): void {
  const normalizedScope = normalizeSearchScope(scope);

  if (normalizedScope.shareToken) {
    form.append("share_token", normalizedScope.shareToken);
    return;
  }
  if (normalizedScope.eventId) {
    form.append("event_id", normalizedScope.eventId);
    return;
  }
  throw new Error("Search scope is required");
}

export async function searchFace(
  scope: SearchScope | string,
  selfie: File,
): Promise<PhotoSearchResponse> {
  const form = new FormData();
  appendSearchScope(form, scope);
  form.append("selfie", selfie);

  return request<PhotoSearchResponse>("/search-face", {
    method: "POST",
    body: form,
  });
}

export async function searchTwoFaces(
  scope: SearchScope | string,
  selfie1: File,
  selfie2: File,
): Promise<PhotoSearchResponse> {
  const form = new FormData();
  appendSearchScope(form, scope);
  form.append("selfie1", selfie1);
  form.append("selfie2", selfie2);

  return request<PhotoSearchResponse>("/search-two-faces", {
    method: "POST",
    body: form,
  });
}

export interface FaceItem {
  face_id: string;
  photo_id: string;
  person_id: string | null;
  bbox: { x1: number; y1: number; x2: number; y2: number; score: number };
  embedding_id: string;
  created_at: string;
}

export interface PersonItem {
  person_id: string;
  event_id: string;
  label: string | null;
  face_count: number;
  sample_face: FaceItem | null;
  created_at: string;
}

export interface PersonInPhotosItem extends PersonItem {
  photos_with_person: number;
}

export interface SharedPeoplePhotoSearchRequest {
  primary_person_id: string;
  secondary_person_id: string;
}

export async function getSharedEvent(shareToken: string): Promise<EventItem> {
  return request<EventItem>(`/events/shared/${shareToken}`);
}

export async function listSharedEventPhotos(
  shareToken: string,
): Promise<PhotoItem[]> {
  return request<PhotoItem[]>(`/events/shared/${shareToken}/photos`);
}

export async function getUniqueFacesAdmin(
  eventId: string,
): Promise<FaceItem[]> {
  return request<FaceItem[]>(`/events/${eventId}/faces/unique`);
}

export async function getUniqueFacesShared(
  shareToken: string,
): Promise<FaceItem[]> {
  return request<FaceItem[]>(`/events/shared/${shareToken}/faces/unique`);
}

export async function getPersonsAdmin(eventId: string): Promise<PersonItem[]> {
  return request<PersonItem[]>(`/events/${eventId}/persons`);
}

export async function getPersonsShared(
  shareToken: string,
): Promise<PersonItem[]> {
  return request<PersonItem[]>(`/events/shared/${shareToken}/persons`);
}

export async function getPersonsInPhotosAdmin(
  eventId: string,
  photoIds: string[],
): Promise<PersonInPhotosItem[]> {
  return request<PersonInPhotosItem[]>(`/events/${eventId}/persons/in-photos`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ photo_ids: photoIds }),
  });
}

export async function getPersonsInPhotosShared(
  shareToken: string,
  photoIds: string[],
): Promise<PersonInPhotosItem[]> {
  return request<PersonInPhotosItem[]>(
    `/events/shared/${shareToken}/persons/in-photos`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ photo_ids: photoIds }),
    },
  );
}

export async function updatePersonLabel(
  eventId: string,
  personId: string,
  label: string | null,
): Promise<PersonItem> {
  return request<PersonItem>(`/events/${eventId}/persons/${personId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ label }),
  });
}

export async function mergePersons(
  eventId: string,
  sourcePersonId: string,
  targetPersonId: string,
): Promise<PersonItem> {
  return request<PersonItem>(`/events/${eventId}/persons/merge`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      source_person_id: sourcePersonId,
      target_person_id: targetPersonId,
    }),
  });
}

export async function getPersonPhotosAdmin(
  eventId: string,
  personId: string,
): Promise<PhotoSearchResponse> {
  return request<PhotoSearchResponse>(
    `/events/${eventId}/persons/${personId}/photos`,
  );
}

export async function getPersonPhotosShared(
  shareToken: string,
  personId: string,
): Promise<PhotoSearchResponse> {
  return request<PhotoSearchResponse>(
    `/events/shared/${shareToken}/persons/${personId}/photos`,
  );
}

export async function searchSharedPeoplePhotosAdmin(
  eventId: string,
  payload: SharedPeoplePhotoSearchRequest,
): Promise<PhotoSearchResponse> {
  return request<PhotoSearchResponse>(`/events/${eventId}/photos/shared-people`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function searchSharedPeoplePhotosShared(
  shareToken: string,
  payload: SharedPeoplePhotoSearchRequest,
): Promise<PhotoSearchResponse> {
  return request<PhotoSearchResponse>(
    `/events/shared/${shareToken}/photos/shared-people`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );
}

export async function getShareLink(
  eventId: string,
): Promise<{ share_url: string }> {
  return request<{ share_url: string }>(`/events/${eventId}/share-link`);
}
