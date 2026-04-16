from .auth_router import router as auth_router
from .event_router import router as event_router
from .photo_router import router as photo_router
from .search_router import router as search_router

__all__ = ["auth_router", "event_router", "photo_router", "search_router"]
