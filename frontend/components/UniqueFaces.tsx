"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  getPersonsInPhotosAdmin,
  getPersonsInPhotosShared,
  getPersonPhotosAdmin,
  getPersonPhotosShared,
  getPersonsAdmin,
  getPersonsShared,
  mergePersons,
  PersonInPhotosItem,
  PersonItem,
  PhotoItem,
  searchSharedPeoplePhotosAdmin,
  searchSharedPeoplePhotosShared,
  updatePersonLabel,
} from "@/lib/api";
import { formatDate } from "@/lib/format";

interface UniqueFacesProps {
  eventId?: string;
  shareToken?: string;
  photos: PhotoItem[];
  onSelectSearch?: (photos: PhotoItem[]) => void;
  onClearSelection?: () => void;
  contextPhotoIds?: string[];
  mode?: "all" | "in-photos";
  title?: string;
  subtitle?: string;
  emptyMessage?: string;
  clearLabel?: string;
  primaryPersonId?: string | null;
  onSelectPerson?: (personId: string | null) => void;
}

export function UniqueFaces({
  eventId,
  shareToken,
  photos,
  onSelectSearch,
  onClearSelection,
  contextPhotoIds,
  mode = "all",
  title = "Detected People",
  subtitle = "Each card maps to one persistent identity cluster in this event.",
  emptyMessage = "No faces extracted yet. Upload event photos first, then wait for background indexing.",
  clearLabel = "Clear Filter",
  primaryPersonId,
  onSelectPerson,
}: UniqueFacesProps): JSX.Element {
  const queryClient = useQueryClient();
  const [draftLabels, setDraftLabels] = useState<Record<string, string>>({});
  const [mergeTargets, setMergeTargets] = useState<Record<string, string>>({});
  const personsQueryKey = ["event-persons", eventId ?? shareToken ?? "unknown"] as const;

  const scopedPhotoIds = (contextPhotoIds ?? []).filter(Boolean);
  const inPhotosMode = mode === "in-photos";

  const {
    data: persons,
    isLoading,
    error,
  } = useQuery<(PersonItem | PersonInPhotosItem)[]>({
    queryKey: [
      ...personsQueryKey,
      mode,
      scopedPhotoIds.join(","),
    ],
    queryFn: () => {
      if (inPhotosMode) {
        if (scopedPhotoIds.length === 0) {
          return Promise.resolve([]);
        }
        if (eventId) {
          return getPersonsInPhotosAdmin(eventId, scopedPhotoIds);
        }
        if (shareToken) {
          return getPersonsInPhotosShared(shareToken, scopedPhotoIds);
        }
        throw new Error("Missing event scope");
      }

      if (eventId) {
        return getPersonsAdmin(eventId);
      }
      if (shareToken) {
        return getPersonsShared(shareToken);
      }
      throw new Error("Missing event scope");
    },
    refetchInterval: 10000,
  });

  const updateLabelMutation = useMutation({
    mutationFn: ({
      personId,
      label,
    }: {
      personId: string;
      label: string | null;
    }) => {
      if (!eventId) {
        throw new Error("Label updates require an event id");
      }
      return updatePersonLabel(eventId, personId, label);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: personsQueryKey,
      });
    },
  });

  const mergeMutation = useMutation({
    mutationFn: ({
      sourcePersonId,
      targetPersonId,
    }: {
      sourcePersonId: string;
      targetPersonId: string;
    }) => {
      if (!eventId) {
        throw new Error("Merge requires an event id");
      }
      return mergePersons(eventId, sourcePersonId, targetPersonId);
    },
    onSuccess: (_data, variables) => {
      setMergeTargets((current) => {
        const next = { ...current };
        delete next[variables.sourcePersonId];
        return next;
      });
      queryClient.invalidateQueries({
        queryKey: personsQueryKey,
      });
    },
  });

  const personPhotosMutation = useMutation({
    mutationFn: (personId: string) => {
      const inCompanionMode = mode === "in-photos" && !!primaryPersonId;
      if (inCompanionMode) {
        if (eventId) {
          return searchSharedPeoplePhotosAdmin(eventId, {
            primary_person_id: primaryPersonId,
            secondary_person_id: personId,
          });
        }
        if (shareToken) {
          return searchSharedPeoplePhotosShared(shareToken, {
            primary_person_id: primaryPersonId,
            secondary_person_id: personId,
          });
        }
        throw new Error("Missing event scope");
      }

      if (eventId) {
        return getPersonPhotosAdmin(eventId, personId);
      }
      if (shareToken) {
        return getPersonPhotosShared(shareToken, personId);
      }
      throw new Error("Missing event scope");
    },
    onSuccess: (response) => {
      onSelectSearch?.(response.photos);
    },
  });

  const sortedPersons = useMemo(
    () =>
      [...(persons ?? [])].sort((a, b) => {
        const aWeight =
          "photos_with_person" in a ? a.photos_with_person : a.face_count;
        const bWeight =
          "photos_with_person" in b ? b.photos_with_person : b.face_count;
        return bWeight - aWeight;
      }),
    [persons],
  );

  const visiblePersons = useMemo(
    () =>
      sortedPersons.filter(
        (person) =>
          !(inPhotosMode && primaryPersonId && person.person_id === primaryPersonId),
      ),
    [inPhotosMode, primaryPersonId, sortedPersons],
  );

  const noCompanionCandidates =
    inPhotosMode && !!primaryPersonId && sortedPersons.length > 0 && visiblePersons.length === 0;

  if (isLoading)
    return (
      <p className="text-sm text-slate-500">Extracting detected people...</p>
    );
  if (error)
    return (
      <p className="text-sm text-red-500">Failed to load detected people.</p>
    );
  if (!visiblePersons.length)
    return (
      <p className="text-sm text-slate-500">
        {noCompanionCandidates
          ? "No additional people found in this photo set yet."
          : emptyMessage}
      </p>
    );

  const handleSaveLabel = (person: PersonItem): void => {
    if (!eventId) {
      return;
    }
    const next = draftLabels[person.person_id] ?? person.label ?? "";
    const normalized = next.trim();
    updateLabelMutation.mutate({
      personId: person.person_id,
      label: normalized.length ? normalized : null,
    });
  };

  const handleSelectPerson = (personId: string): void => {
    onSelectPerson?.(personId);
    personPhotosMutation.mutate(personId);
  };

  const handleMerge = (
    sourcePersonId: string,
    targetPersonId: string,
  ): void => {
    if (!eventId) {
      return;
    }
    if (!targetPersonId) {
      return;
    }
    mergeMutation.mutate({ sourcePersonId, targetPersonId });
  };

  return (
    <section className="mt-6 glass rounded-2xl p-5 shadow-card sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="mb-2 text-xl font-semibold text-ink">
            {title}
          </h2>
          <p className="text-sm text-slate-600">
            {subtitle}
          </p>
        </div>
        {onSelectSearch ? (
          <button
            type="button"
            onClick={() => {
              onSelectPerson?.(null);
              if (onClearSelection) {
                onClearSelection();
                return;
              }
              onSelectSearch(photos);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {clearLabel}
          </button>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visiblePersons.map((person, index) => {
          const sampleFace = person.sample_face;
          const photo = sampleFace
            ? photos.find((item) => item.photo_id === sampleFace.photo_id)
            : null;
          if (!photo) {
            return null;
          }

          const labelValue =
            draftLabels[person.person_id] ?? person.label ?? "";
          const displayName = person.label?.trim() || `Person ${index + 1}`;

          const content = (
            <>
              <img
                src={photo.thumbnail_url || photo.image_url}
                alt={`Sample photo for ${displayName}`}
                className="h-32 w-full object-cover"
              />
              <div className="space-y-1 p-3">
                <p className="text-sm font-semibold text-ink">{displayName}</p>
                <p className="text-xs text-slate-500">
                  Detected on {formatDate(photo.created_at)}
                </p>
                <p className="text-xs text-slate-500">
                  Faces linked: {person.face_count}
                </p>
                {"photos_with_person" in person ? (
                  <p className="text-xs text-slate-500">
                    Appears in selected photos: {person.photos_with_person}
                  </p>
                ) : null}
                {sampleFace ? (
                  <p className="text-xs text-slate-500">
                    Bounding box: {sampleFace.bbox.x1}, {sampleFace.bbox.y1},{" "}
                    {sampleFace.bbox.x2}, {sampleFace.bbox.y2}
                  </p>
                ) : null}

                {eventId ? (
                  <>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="text"
                        value={labelValue}
                        onClick={(event) => event.stopPropagation()}
                        onChange={(event) =>
                          setDraftLabels((current) => ({
                            ...current,
                            [person.person_id]: event.target.value,
                          }))
                        }
                        placeholder="Add label"
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-700"
                      />
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleSaveLabel(person);
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Save
                      </button>
                    </div>

                    <div className="mt-2 flex items-center gap-2">
                      <select
                        value={mergeTargets[person.person_id] ?? ""}
                        onClick={(event) => event.stopPropagation()}
                        onChange={(event) =>
                          setMergeTargets((current) => ({
                            ...current,
                            [person.person_id]: event.target.value,
                          }))
                        }
                        className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-700"
                      >
                        <option value="">Merge into...</option>
                        {visiblePersons
                          .filter(
                            (candidate) =>
                              candidate.person_id !== person.person_id,
                          )
                          .map((candidate, candidateIndex) => {
                            const candidateName =
                              candidate.label?.trim() ||
                              `Person ${candidateIndex + 1}`;
                            const shortId = candidate.person_id.slice(0, 8);
                            return (
                              <option
                                key={candidate.person_id}
                                value={candidate.person_id}
                              >
                                {candidateName} · {shortId}
                              </option>
                            );
                          })}
                      </select>
                      <button
                        type="button"
                        disabled={
                          !(mergeTargets[person.person_id] ?? "") ||
                          mergeMutation.isPending
                        }
                        onClick={(event) => {
                          event.stopPropagation();
                          handleMerge(
                            person.person_id,
                            mergeTargets[person.person_id] ?? "",
                          );
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Merge
                      </button>
                    </div>
                  </>
                ) : null}
              </div>
            </>
          );

          return (
            <article
              key={person.person_id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white/80 shadow-sm"
            >
              {content}
              {onSelectSearch ? (
                <div className="border-t border-slate-200 px-3 pb-3 pt-2">
                  <button
                    type="button"
                    className="w-full rounded-lg bg-sea px-3 py-2 text-xs font-semibold text-white transition hover:bg-sea/90 disabled:cursor-not-allowed disabled:opacity-60"
                    onClick={() => handleSelectPerson(person.person_id)}
                    disabled={personPhotosMutation.isPending}
                  >
                    {personPhotosMutation.isPending
                      ? "Loading photos..."
                      : mode === "in-photos"
                        ? "Show photos with this person"
                        : "Show this person's photos"}
                  </button>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
