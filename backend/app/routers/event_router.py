from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..dependencies import get_current_user, get_db
from ..models.event_model import Event
from ..models.face_model import Face
from ..models.person_model import Person
from ..models.photo_model import Photo
from ..models.user_model import User
from ..schemas.event_schema import EventCreate, EventRead
from ..schemas.face_schema import FaceRead
from ..schemas.person_schema import (
    PersonInPhotosRead,
    PersonInPhotosRequest,
    PersonLabelUpdate,
    PersonMergeRequest,
    PersonRead,
)
from ..schemas.photo_schema import (
    PhotoRead,
    PhotoSearchResponse,
    SharedPeoplePhotoSearchRequest,
)
from ..services.event_service import EventService
from ..services.person_service import PersonService
from ..services.search_service import SearchService

router = APIRouter(tags=["events"])


def _event_read_with_counts(event: Event, db: Session) -> EventRead:
    """Build an EventRead with photo_count and face_count populated."""
    photo_count = (
        db.query(func.count(Photo.photo_id))
        .filter(Photo.event_id == event.event_id)
        .scalar()
    ) or 0
    face_count = (
        db.query(func.count(Face.face_id))
        .join(Photo, Face.photo_id == Photo.photo_id)
        .filter(Photo.event_id == event.event_id)
        .scalar()
    ) or 0
    data = EventRead.model_validate(event)
    data.photo_count = photo_count
    data.face_count = face_count
    return data


def _to_person_read(row: dict) -> PersonRead:
    person = row["person"]
    sample_face = row.get("sample_face")
    return PersonRead(
        person_id=person.person_id,
        event_id=person.event_id,
        label=person.label,
        face_count=row["face_count"],
        sample_face=FaceRead.model_validate(sample_face)
        if sample_face is not None
        else None,
        created_at=person.created_at,
    )


def _to_person_in_photos_read(row: dict) -> PersonInPhotosRead:
    base = _to_person_read(row)
    return PersonInPhotosRead(
        **base.model_dump(),
        photos_with_person=int(row.get("photos_with_person", 0)),
    )


@router.post("/events", response_model=EventRead, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> EventRead:
    service = EventService(db)
    try:
        event = service.create_event(
            user_id=user.user_id, event_name=payload.event_name
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        )
    return EventRead.model_validate(event)


@router.get("/events", response_model=list[EventRead])
def list_events(
    db: Session = Depends(get_db), user: User = Depends(get_current_user)
) -> list[EventRead]:
    service = EventService(db)
    events = service.list_events(user.user_id)
    return [_event_read_with_counts(event, db) for event in events]


@router.get("/events/{event_id}", response_model=EventRead)
def get_event(
    event_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> EventRead:
    service = EventService(db)
    try:
        event = service.get_event(event_id)
    except LookupError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    if event.user_id != user.user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")
    return _event_read_with_counts(event, db)


@router.get("/events/{event_id}/share-link")
def get_share_link(
    event_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> dict[str, str]:
    service = EventService(db)
    try:
        event = service.get_event(event_id)
    except LookupError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    if event.user_id != user.user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden")

    base_url = str(request.base_url).rstrip("/")
    # Replace the backend base_url port 8000 with 3000 for frontend (assuming standard local dev)
    frontend_url = base_url.replace(":8000", ":3000")
    return {"share_url": f"{frontend_url}/share/{event.share_token}"}


@router.get("/events/shared/{share_token}", response_model=EventRead)
def get_shared_event(share_token: str, db: Session = Depends(get_db)) -> EventRead:
    event = db.query(Event).filter(Event.share_token == share_token).first()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )
    return _event_read_with_counts(event, db)


@router.get("/events/{event_id}/persons", response_model=list[PersonRead])
def list_persons_admin(
    event_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[PersonRead]:
    event = db.get(Event, event_id)
    if event is None or event.user_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    rows = PersonService(db).list_event_persons(event_id)
    return [_to_person_read(row) for row in rows]


@router.get("/events/shared/{share_token}/persons", response_model=list[PersonRead])
def list_persons_shared(
    share_token: str,
    db: Session = Depends(get_db),
) -> list[PersonRead]:
    event = db.query(Event).filter(Event.share_token == share_token).first()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    rows = PersonService(db).list_event_persons(event.event_id)
    return [_to_person_read(row) for row in rows]


@router.post(
    "/events/{event_id}/persons/in-photos",
    response_model=list[PersonInPhotosRead],
)
def list_persons_in_photos_admin(
    event_id: UUID,
    payload: PersonInPhotosRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[PersonInPhotosRead]:
    event = db.get(Event, event_id)
    if event is None or event.user_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    rows = PersonService(db).list_persons_in_photos(
        event_id=event_id,
        photo_ids=payload.photo_ids,
    )
    return [_to_person_in_photos_read(row) for row in rows]


@router.post(
    "/events/shared/{share_token}/persons/in-photos",
    response_model=list[PersonInPhotosRead],
)
def list_persons_in_photos_shared(
    share_token: str,
    payload: PersonInPhotosRequest,
    db: Session = Depends(get_db),
) -> list[PersonInPhotosRead]:
    event = db.query(Event).filter(Event.share_token == share_token).first()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    rows = PersonService(db).list_persons_in_photos(
        event_id=event.event_id,
        photo_ids=payload.photo_ids,
    )
    return [_to_person_in_photos_read(row) for row in rows]


@router.patch("/events/{event_id}/persons/{person_id}", response_model=PersonRead)
def update_person_label(
    event_id: UUID,
    person_id: UUID,
    payload: PersonLabelUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> PersonRead:
    event = db.get(Event, event_id)
    if event is None or event.user_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    service = PersonService(db)
    try:
        person = service.update_label(
            event_id=event_id,
            person_id=person_id,
            label=payload.label,
        )
    except LookupError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Person not found"
        )

    row = next(
        (
            item
            for item in service.list_event_persons(event_id)
            if item["person"].person_id == person.person_id
        ),
        None,
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Person not found"
        )
    return _to_person_read(row)


@router.post("/events/{event_id}/persons/merge", response_model=PersonRead)
def merge_persons_admin(
    event_id: UUID,
    payload: PersonMergeRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> PersonRead:
    event = db.get(Event, event_id)
    if event is None or event.user_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    service = PersonService(db)
    try:
        target_person = service.merge_persons(
            event_id=event_id,
            source_person_id=payload.source_person_id,
            target_person_id=payload.target_person_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except LookupError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Person not found"
        )

    row = next(
        (
            item
            for item in service.list_event_persons(event_id)
            if item["person"].person_id == target_person.person_id
        ),
        None,
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Person not found"
        )
    return _to_person_read(row)


@router.get(
    "/events/{event_id}/persons/{person_id}/photos",
    response_model=PhotoSearchResponse,
)
def get_person_photos_admin(
    event_id: UUID,
    person_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> PhotoSearchResponse:
    event = db.get(Event, event_id)
    if event is None or event.user_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    person = db.get(Person, person_id)
    if person is None or person.event_id != event_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Person not found"
        )

    photos = SearchService(db).get_photos_for_person(
        event_id=event_id,
        person_id=person_id,
    )
    return PhotoSearchResponse(
        photos=[PhotoRead.model_validate(photo) for photo in photos]
    )


@router.get(
    "/events/shared/{share_token}/persons/{person_id}/photos",
    response_model=PhotoSearchResponse,
)
def get_person_photos_shared(
    share_token: str,
    person_id: UUID,
    db: Session = Depends(get_db),
) -> PhotoSearchResponse:
    event = db.query(Event).filter(Event.share_token == share_token).first()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    person = db.get(Person, person_id)
    if person is None or person.event_id != event.event_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Person not found"
        )

    photos = SearchService(db).get_photos_for_person(
        event_id=event.event_id,
        person_id=person_id,
    )
    return PhotoSearchResponse(
        photos=[PhotoRead.model_validate(photo) for photo in photos]
    )


@router.post(
    "/events/{event_id}/photos/shared-people",
    response_model=PhotoSearchResponse,
)
def get_shared_people_photos_admin(
    event_id: UUID,
    payload: SharedPeoplePhotoSearchRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> PhotoSearchResponse:
    event = db.get(Event, event_id)
    if event is None or event.user_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    primary = db.get(Person, payload.primary_person_id)
    secondary = db.get(Person, payload.secondary_person_id)
    if (
        primary is None
        or secondary is None
        or primary.event_id != event_id
        or secondary.event_id != event_id
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Person not found"
        )

    if payload.primary_person_id == payload.secondary_person_id:
        photos = SearchService(db).get_photos_for_person(
            event_id=event_id,
            person_id=payload.primary_person_id,
        )
        return PhotoSearchResponse(
            photos=[PhotoRead.model_validate(photo) for photo in photos]
        )

    primary_photos = SearchService(db).get_photos_for_person(
        event_id=event_id,
        person_id=payload.primary_person_id,
    )
    primary_photo_ids = {photo.photo_id for photo in primary_photos}

    photos = SearchService(db).get_photos_for_person(
        event_id=event_id,
        person_id=payload.secondary_person_id,
        within_photo_ids=primary_photo_ids,
    )
    return PhotoSearchResponse(
        photos=[PhotoRead.model_validate(photo) for photo in photos]
    )


@router.post(
    "/events/shared/{share_token}/photos/shared-people",
    response_model=PhotoSearchResponse,
)
def get_shared_people_photos_shared(
    share_token: str,
    payload: SharedPeoplePhotoSearchRequest,
    db: Session = Depends(get_db),
) -> PhotoSearchResponse:
    event = db.query(Event).filter(Event.share_token == share_token).first()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    primary = db.get(Person, payload.primary_person_id)
    secondary = db.get(Person, payload.secondary_person_id)
    if (
        primary is None
        or secondary is None
        or primary.event_id != event.event_id
        or secondary.event_id != event.event_id
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Person not found"
        )

    if payload.primary_person_id == payload.secondary_person_id:
        photos = SearchService(db).get_photos_for_person(
            event_id=event.event_id,
            person_id=payload.primary_person_id,
        )
        return PhotoSearchResponse(
            photos=[PhotoRead.model_validate(photo) for photo in photos]
        )

    primary_photos = SearchService(db).get_photos_for_person(
        event_id=event.event_id,
        person_id=payload.primary_person_id,
    )
    primary_photo_ids = {photo.photo_id for photo in primary_photos}

    photos = SearchService(db).get_photos_for_person(
        event_id=event.event_id,
        person_id=payload.secondary_person_id,
        within_photo_ids=primary_photo_ids,
    )
    return PhotoSearchResponse(
        photos=[PhotoRead.model_validate(photo) for photo in photos]
    )


@router.get("/events/{event_id}/faces/unique", response_model=list[FaceRead])
def get_unique_faces_admin(
    event_id: UUID,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> list[FaceRead]:
    event = db.get(Event, event_id)
    if event is None or event.user_id != user.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    unique_faces = SearchService(db).get_unique_faces(event_id)
    return [FaceRead.model_validate(f) for f in unique_faces]


@router.get("/events/shared/{share_token}/faces/unique", response_model=list[FaceRead])
def get_unique_faces_shared(
    share_token: str,
    db: Session = Depends(get_db),
) -> list[FaceRead]:
    event = db.query(Event).filter(Event.share_token == share_token).first()
    if event is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Event not found"
        )

    unique_faces = SearchService(db).get_unique_faces(event.event_id)
    return [FaceRead.model_validate(f) for f in unique_faces]
