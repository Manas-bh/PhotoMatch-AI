from __future__ import annotations

from sqlalchemy import create_engine
from sqlalchemy import text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    pass


engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    pool_size=20,
    max_overflow=40,
)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def ensure_person_identity_schema() -> None:
    if not str(engine.url).startswith("postgresql"):
        return

    with engine.begin() as connection:
        connection.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS persons (
                    person_id UUID PRIMARY KEY,
                    event_id UUID NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
                    label VARCHAR(255),
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
                )
                """
            )
        )
        connection.execute(
            text("ALTER TABLE faces ADD COLUMN IF NOT EXISTS person_id UUID")
        )
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_faces_person_id ON faces(person_id)"
            )
        )
        connection.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_persons_event_id ON persons(event_id)"
            )
        )
