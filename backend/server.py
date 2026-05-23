from dotenv import load_dotenv
from pathlib import Path
import os

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import logging
import uuid
import bcrypt
import jwt as pyjwt
from datetime import datetime, timezone, timedelta
from typing import List, Optional

import io
import csv
import zipfile
import re
import qrcode
from openpyxl import load_workbook
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from PIL import Image, ImageDraw, ImageFont

from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, status, UploadFile, File
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr


# ---------- DB Setup ----------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# ---------- App ----------
app = FastAPI(title="EventOps API")
api_router = APIRouter(prefix="/api")

# ---------- Auth helpers ----------
JWT_ALGORITHM = "HS256"


def get_jwt_secret() -> str:
    return os.environ["JWT_SECRET"]


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    if not hashed or not isinstance(hashed, str):
        return False
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(hours=24),
        "type": "access",
    }
    return pyjwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)


def create_refresh_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
        "type": "refresh",
    }
    return pyjwt.encode(payload, get_jwt_secret(), algorithm=JWT_ALGORITHM)


def set_auth_cookies(response: Response, access: str, refresh: str):
    response.set_cookie("access_token", access, httponly=True, secure=False,
                        samesite="lax", max_age=60 * 60 * 24, path="/")
    response.set_cookie("refresh_token", refresh, httponly=True, secure=False,
                        samesite="lax", max_age=60 * 60 * 24 * 7, path="/")


def clear_auth_cookies(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = pyjwt.decode(token, get_jwt_secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except pyjwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except pyjwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


def is_global_admin(user: dict) -> bool:
    return user.get("role") == "admin"


# ---------- Branding (global site-wide background) ----------
class BrandingIn(BaseModel):
    background_image_url: Optional[str] = None  # base64 data URL or http URL; "" clears it
    welcome_sound_url: Optional[str] = None     # base64 data URL of audio; "" clears it


@api_router.get("/branding")
async def get_branding():
    """Public — used by all pages including login."""
    doc = await db.settings.find_one({"id": "branding"}, {"_id": 0})
    return doc or {"id": "branding", "background_image_url": None, "welcome_sound_url": None}


@api_router.put("/branding")
async def set_branding(payload: BrandingIn, _admin: dict = Depends(require_admin)):
    update = {
        "background_image_url": (payload.background_image_url or None),
        "welcome_sound_url": (payload.welcome_sound_url or None),
    }
    await db.settings.update_one({"id": "branding"}, {"$set": update}, upsert=True)
    doc = await db.settings.find_one({"id": "branding"}, {"_id": 0})
    return doc


def event_role_for(user: dict, event: dict) -> Optional[str]:
    """Returns the effective role this user has on this event:
    'admin' (global), 'subadmin', 'user', or None.
    """
    if is_global_admin(user):
        return "admin"
    for m in event.get("members", []) or []:
        if m.get("user_id") == user["id"]:
            r = m.get("role")
            if r in ("subadmin", "user"):
                return r
    return None


async def _get_event_with_access(event_id: str, user: dict,
                                  min_role: str = "user") -> dict:
    """Fetch event and assert user has at least the required role.
    min_role: 'user' (any member), 'subadmin' (can edit), 'admin' (global only).
    Raises 404 if event doesn't exist or user has no access (avoid info leak).
    """
    ev = await db.events.find_one({"id": event_id}, {"_id": 0})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    role = event_role_for(user, ev)
    if role is None:
        raise HTTPException(status_code=404, detail="Event not found")
    if min_role == "admin" and role != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    if min_role == "subadmin" and role not in ("admin", "subadmin"):
        raise HTTPException(status_code=403, detail="Sub-admin access required")
    return ev


# ---------- Models ----------
class UserPublic(BaseModel):
    id: str
    name: str
    email: EmailStr
    role: str = "organizer"
    created_at: datetime


class RegisterIn(BaseModel):
    name: str
    email: EmailStr
    password: str


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str


class EventIn(BaseModel):
    name: str
    date: Optional[str] = None
    location: Optional[str] = None
    logo_url: Optional[str] = None
    description: Optional[str] = None
    organizer_name: Optional[str] = None
    organizer_logo_url: Optional[str] = None
    welcome_subtitle: Optional[str] = None
    welcome_font: Optional[str] = None
    live_board_theme: Optional[str] = None


class PlanIn(BaseModel):
    plan: str  # "standard" | "premium" | "luxury"


class Event(EventIn):
    id: str
    owner_id: str
    created_at: datetime
    members: List[dict] = Field(default_factory=list)
    effective_role: Optional[str] = None  # computed: admin | subadmin | user | None
    plan: Optional[str] = None  # None | "standard" | "premium" | "luxury"


class GuestIn(BaseModel):
    name: str
    contact: Optional[str] = None
    partner_name: Optional[str] = None
    table_id: Optional[str] = None
    seat_label: Optional[str] = None
    vip: bool = False


class GuestUpdate(BaseModel):
    name: Optional[str] = None
    contact: Optional[str] = None
    partner_name: Optional[str] = None
    status: Optional[str] = None  # invited | confirmed | checked_in
    table_id: Optional[str] = None
    seat_label: Optional[str] = None
    vip: Optional[bool] = None


class Guest(BaseModel):
    id: str
    event_id: str
    name: str
    contact: Optional[str] = None
    partner_name: Optional[str] = None
    status: str = "invited"
    table_id: Optional[str] = None
    seat_label: Optional[str] = None
    qr_token: str
    vip: bool = False
    checked_in_at: Optional[datetime] = None
    created_at: datetime


class TableIn(BaseModel):
    name: str
    capacity: int = 8
    type: str = "table"   # "table" | "row" | "open"
    rows: int = 1         # used when type == "row"
    position_x: Optional[float] = None
    position_y: Optional[float] = None


class TablePositionIn(BaseModel):
    position_x: float
    position_y: float


class Table(TableIn):
    id: str
    event_id: str
    created_at: datetime


class CheckInIn(BaseModel):
    qr_token: str


# ---------- Auth Endpoints ----------
@api_router.post("/auth/register")
async def register(payload: RegisterIn, response: Response):
    raise HTTPException(
        status_code=403,
        detail="Self-registration is disabled. Contact an admin to create an account."
    )


@api_router.post("/auth/login")
async def login(payload: LoginIn, response: Response):
    email = payload.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    access = create_access_token(user["id"], email)
    refresh = create_refresh_token(user["id"])
    set_auth_cookies(response, access, refresh)
    return {
        "id": user["id"], "name": user["name"], "email": email,
        "role": user.get("role", "organizer"), "created_at": user["created_at"],
    }


@api_router.post("/auth/logout")
async def logout(response: Response, _user: dict = Depends(get_current_user)):
    clear_auth_cookies(response)
    return {"ok": True}


@api_router.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user


@api_router.post("/auth/change-password")
async def change_password(payload: ChangePasswordIn, user: dict = Depends(get_current_user)):
    if len(payload.new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters")
    if payload.new_password == payload.current_password:
        raise HTTPException(status_code=400, detail="New password must be different from current password")
    full = await db.users.find_one({"id": user["id"]})
    if not full:
        raise HTTPException(status_code=404, detail="User not found")
    if not verify_password(payload.current_password, full.get("password_hash", "")):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"password_hash": hash_password(payload.new_password)}},
    )
    return {"ok": True}


# ---------- Events ----------
@api_router.post("/events", response_model=Event)
async def create_event(payload: EventIn, user: dict = Depends(require_admin)):
    ev_id = str(uuid.uuid4())
    doc = {
        "id": ev_id,
        "owner_id": user["id"],
        "name": payload.name,
        "date": payload.date,
        "location": payload.location,
        "logo_url": payload.logo_url,
        "description": payload.description,
        "organizer_name": payload.organizer_name,
        "organizer_logo_url": payload.organizer_logo_url,
        "welcome_subtitle": payload.welcome_subtitle,
        "welcome_font": payload.welcome_font,
        "live_board_theme": payload.live_board_theme,
        "members": [],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.events.insert_one(doc)
    doc.pop("_id", None)
    doc["effective_role"] = "admin"
    return doc


@api_router.get("/events", response_model=List[Event])
async def list_events(user: dict = Depends(get_current_user)):
    if is_global_admin(user):
        cur = db.events.find({}, {"_id": 0}).sort("created_at", -1)
    else:
        cur = db.events.find({"members.user_id": user["id"]}, {"_id": 0}).sort("created_at", -1)
    docs = await cur.to_list(1000)
    for d in docs:
        d.setdefault("members", [])
        d["effective_role"] = event_role_for(user, d)
    return docs


@api_router.get("/events/{event_id}", response_model=Event)
async def get_event(event_id: str, user: dict = Depends(get_current_user)):
    ev = await _get_event_with_access(event_id, user, min_role="user")
    ev.setdefault("members", [])
    ev["effective_role"] = event_role_for(user, ev)
    return ev


@api_router.put("/events/{event_id}", response_model=Event)
async def update_event(event_id: str, payload: dict, user: dict = Depends(require_admin)):
    ev = await db.events.find_one({"id": event_id})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    allowed = {"name", "date", "location", "logo_url", "description",
               "organizer_name", "organizer_logo_url",
               "welcome_subtitle", "welcome_font", "live_board_theme"}
    update = {k: v for k, v in (payload or {}).items() if k in allowed}
    if not update:
        raise HTTPException(status_code=400, detail="No valid fields to update")
    await db.events.update_one({"id": event_id}, {"$set": update})
    ev = await db.events.find_one({"id": event_id}, {"_id": 0})
    ev.setdefault("members", [])
    ev["effective_role"] = "admin"
    return ev


@api_router.delete("/events/{event_id}")
async def delete_event(event_id: str, user: dict = Depends(require_admin)):
    ev = await db.events.find_one({"id": event_id})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    await db.events.delete_one({"id": event_id})
    await db.guests.delete_many({"event_id": event_id})
    await db.tables.delete_many({"event_id": event_id})
    return {"ok": True}


# ---------- Helpers for event access ----------
async def _assert_event_exists(event_id: str, user: Optional[dict] = None,
                                require_subadmin: bool = False) -> dict:
    if user is None:
        ev = await db.events.find_one({"id": event_id})
        if not ev:
            raise HTTPException(status_code=404, detail="Event not found")
        return ev
    min_role = "subadmin" if require_subadmin else "user"
    return await _get_event_with_access(event_id, user, min_role=min_role)


# ---------- Plan gating ----------
VALID_PLANS = {"standard", "premium", "luxury"}
# Feature -> minimum plan tier
PLAN_TIERS = {"standard": 1, "premium": 2, "luxury": 3}


async def _assert_plan_at_least(event_id: str, required: str):
    """Raise 403 if event plan is below the required tier."""
    ev = await db.events.find_one({"id": event_id}, {"_id": 0, "plan": 1})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    plan = ev.get("plan")
    if not plan:
        raise HTTPException(status_code=403, detail="Event has no plan assigned. Ask an admin to assign one.")
    if PLAN_TIERS.get(plan, 0) < PLAN_TIERS.get(required, 0):
        raise HTTPException(
            status_code=403,
            detail=f"This feature requires the '{required}' plan or higher (current: '{plan}').",
        )


@api_router.put("/events/{event_id}/plan", response_model=Event)
async def set_event_plan(event_id: str, payload: PlanIn, user: dict = Depends(require_admin)):
    if payload.plan not in VALID_PLANS:
        raise HTTPException(status_code=400, detail="Invalid plan. Must be standard, premium, or luxury.")
    res = await db.events.update_one({"id": event_id}, {"$set": {"plan": payload.plan}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Event not found")
    ev = await db.events.find_one({"id": event_id}, {"_id": 0})
    ev["effective_role"] = "admin"
    return ev


# ---------- Tables ----------
@api_router.post("/events/{event_id}/tables", response_model=Table)
async def create_table(event_id: str, payload: TableIn, user: dict = Depends(get_current_user)):
    await _assert_event_exists(event_id, user, require_subadmin=True)
    await _assert_plan_at_least(event_id, "premium")
    if payload.type not in ("table", "row", "open"):
        raise HTTPException(status_code=400, detail="Invalid section type")
    t_id = str(uuid.uuid4())
    doc = {
        "id": t_id, "event_id": event_id,
        "name": payload.name,
        "capacity": max(1, payload.capacity),
        "type": payload.type,
        "rows": max(1, payload.rows) if payload.type == "row" else 1,
        "position_x": payload.position_x,
        "position_y": payload.position_y,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.tables.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.put("/events/{event_id}/tables/{table_id}/position")
async def update_table_position(event_id: str, table_id: str, payload: TablePositionIn,
                                  user: dict = Depends(get_current_user)):
    await _assert_event_exists(event_id, user, require_subadmin=True)
    await _assert_plan_at_least(event_id, "premium")
    res = await db.tables.update_one(
        {"id": table_id, "event_id": event_id},
        {"$set": {"position_x": payload.position_x, "position_y": payload.position_y}}
    )
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Table not found")
    return {"ok": True}


@api_router.get("/events/{event_id}/tables", response_model=List[Table])
async def list_tables(event_id: str, user: dict = Depends(get_current_user)):
    await _assert_event_exists(event_id, user)
    cur = db.tables.find({"event_id": event_id}, {"_id": 0}).sort("created_at", 1)
    docs = await cur.to_list(1000)
    # Backfill defaults for legacy docs
    for d in docs:
        d.setdefault("type", "table")
        d.setdefault("rows", 1)
        d.setdefault("position_x", None)
        d.setdefault("position_y", None)
    return docs


@api_router.delete("/events/{event_id}/tables/{table_id}")
async def delete_table(event_id: str, table_id: str, user: dict = Depends(get_current_user)):
    await _assert_event_exists(event_id, user, require_subadmin=True)
    await _assert_plan_at_least(event_id, "premium")
    res = await db.tables.delete_one({"id": table_id, "event_id": event_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Table not found")
    # Unassign guests on this table
    await db.guests.update_many(
        {"event_id": event_id, "table_id": table_id},
        {"$set": {"table_id": None, "seat_label": None}},
    )
    return {"ok": True}


# ---------- Guests ----------
@api_router.post("/events/{event_id}/guests", response_model=Guest)
async def create_guest(event_id: str, payload: GuestIn, user: dict = Depends(get_current_user)):
    await _assert_event_exists(event_id, user, require_subadmin=True)
    # Seat assignment at creation requires premium+
    if payload.table_id or payload.seat_label:
        await _assert_plan_at_least(event_id, "premium")
    g_id = str(uuid.uuid4())
    doc = {
        "id": g_id,
        "event_id": event_id,
        "name": payload.name,
        "contact": payload.contact,
        "partner_name": payload.partner_name or None,
        "status": "invited",
        "table_id": payload.table_id,
        "seat_label": payload.seat_label,
        "vip": bool(payload.vip),
        "qr_token": uuid.uuid4().hex,
        "checked_in_at": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.guests.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/events/{event_id}/guests", response_model=List[Guest])
async def list_guests(event_id: str, user: dict = Depends(get_current_user)):
    await _assert_event_exists(event_id, user)
    cur = db.guests.find({"event_id": event_id}, {"_id": 0}).sort("created_at", 1)
    return await cur.to_list(5000)


@api_router.put("/events/{event_id}/guests/{guest_id}", response_model=Guest)
async def update_guest(event_id: str, guest_id: str, payload: GuestUpdate,
                       user: dict = Depends(get_current_user)):
    ev = await _assert_event_exists(event_id, user)
    role = event_role_for(user, ev)
    update = {k: v for k, v in payload.model_dump().items() if v is not None}
    # Only admins/sub-admins can update guests via this endpoint
    # (event-user role can only check-in via the /check-in endpoint)
    if role not in ("admin", "subadmin"):
        raise HTTPException(status_code=403,
                            detail="Only sub-admins or admins can update guest records")
    if "status" in update and update["status"] not in ("invited", "confirmed", "checked_in", "absent"):
        raise HTTPException(status_code=400, detail="Invalid status")
    if "status" in update and update["status"] == "checked_in":
        update["checked_in_at"] = datetime.now(timezone.utc).isoformat()
    # Seat/table assignment requires premium+ plan
    if ("table_id" in update or "seat_label" in update):
        await _assert_plan_at_least(event_id, "premium")
    res = await db.guests.update_one({"id": guest_id, "event_id": event_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Guest not found")
    g = await db.guests.find_one({"id": guest_id}, {"_id": 0})
    return g


@api_router.delete("/events/{event_id}/guests/{guest_id}")
async def delete_guest(event_id: str, guest_id: str, user: dict = Depends(get_current_user)):
    await _assert_event_exists(event_id, user, require_subadmin=True)
    res = await db.guests.delete_one({"id": guest_id, "event_id": event_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Guest not found")
    return {"ok": True}


@api_router.post("/events/{event_id}/check-in", response_model=Guest)
async def check_in(event_id: str, payload: CheckInIn, user: dict = Depends(get_current_user)):
    await _assert_event_exists(event_id, user)
    g = await db.guests.find_one({"event_id": event_id, "qr_token": payload.qr_token})
    if not g:
        raise HTTPException(status_code=404, detail="Guest not found for this QR")
    if g["status"] == "checked_in":
        g.pop("_id", None)
        return g
    await db.guests.update_one(
        {"id": g["id"]},
        {"$set": {"status": "checked_in",
                  "checked_in_at": datetime.now(timezone.utc).isoformat()}}
    )
    g = await db.guests.find_one({"id": g["id"]}, {"_id": 0})
    return g


@api_router.get("/events/{event_id}/stats")
async def event_stats(event_id: str, user: dict = Depends(get_current_user)):
    await _assert_event_exists(event_id, user)
    total = await db.guests.count_documents({"event_id": event_id})
    checked_in = await db.guests.count_documents({"event_id": event_id, "status": "checked_in"})
    confirmed = await db.guests.count_documents({"event_id": event_id, "status": "confirmed"})
    invited = await db.guests.count_documents({"event_id": event_id, "status": "invited"})
    tables = await db.tables.count_documents({"event_id": event_id})
    return {
        "total": total, "checked_in": checked_in,
        "confirmed": confirmed, "invited": invited, "tables": tables,
    }


# ---------- Public live arrival board ----------
@api_router.get("/events/{event_id}/live")
async def live_event_feed(event_id: str, since: Optional[str] = None,
                           limit: int = 30):
    """Public endpoint (no auth). Returns event meta + most recent check-ins
    so the live arrival board can be displayed on a TV at the door.
    URL acts as a share token (UUID); anyone with the link can view.
    """
    ev = await db.events.find_one({"id": event_id}, {"_id": 0})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    # Live board is a luxury feature
    if PLAN_TIERS.get(ev.get("plan") or "", 0) < PLAN_TIERS["luxury"]:
        raise HTTPException(status_code=403, detail="Live board requires the 'luxury' plan.")
    # Recent check-ins
    query = {"event_id": event_id, "status": "checked_in"}
    if since:
        query["checked_in_at"] = {"$gt": since}
    cur = db.guests.find(
        query,
        {"_id": 0, "id": 1, "name": 1, "partner_name": 1, "seat_label": 1,
         "table_id": 1, "vip": 1, "checked_in_at": 1}
    ).sort("checked_in_at", -1).limit(max(1, min(100, limit)))
    recent = await cur.to_list(limit)

    # Table names
    table_ids = list({g.get("table_id") for g in recent if g.get("table_id")})
    table_name_by_id = {}
    if table_ids:
        tdocs = await db.tables.find(
            {"id": {"$in": table_ids}}, {"_id": 0, "id": 1, "name": 1}
        ).to_list(1000)
        table_name_by_id = {t["id"]: t["name"] for t in tdocs}
    for g in recent:
        g["table_name"] = table_name_by_id.get(g.get("table_id"))

    # Stats
    total = await db.guests.count_documents({"event_id": event_id})
    checked_in = await db.guests.count_documents(
        {"event_id": event_id, "status": "checked_in"}
    )
    return {
        "event": {
            "id": ev["id"], "name": ev["name"],
            "date": ev.get("date"), "location": ev.get("location"),
            "logo_url": ev.get("logo_url"),
            "organizer_name": ev.get("organizer_name"),
            "organizer_logo_url": ev.get("organizer_logo_url"),
            "live_board_theme": ev.get("live_board_theme"),
            "welcome_font": ev.get("welcome_font"),
            "welcome_subtitle": ev.get("welcome_subtitle"),
        },
        "stats": {"total": total, "checked_in": checked_in},
        "recent_check_ins": recent,
    }




# ---------- Import / Export ----------
ALLOWED_STATUSES = {"invited", "confirmed", "checked_in", "absent"}
IMPORT_COLUMNS = ["name", "vip", "partner_name", "table_name", "seat_label"]


def _parse_bool(value) -> bool:
    s = str(value or "").strip().lower()
    return s in ("true", "1", "yes", "y", "vip", "ya")


def _normalize(value):
    if value is None:
        return ""
    return str(value).strip()


def _parse_import_file(content: bytes, filename: str):
    """Return list[dict] of rows. Raises HTTPException on bad file."""
    name = (filename or "").lower()
    rows = []
    if name.endswith(".xlsx") or name.endswith(".xlsm"):
        try:
            wb = load_workbook(io.BytesIO(content), data_only=True, read_only=True)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid Excel file: {e}")
        ws = wb.active
        header = None
        for row in ws.iter_rows(values_only=True):
            if header is None:
                header = [(_normalize(c) or "").lower() for c in row]
                continue
            if all((c is None or str(c).strip() == "") for c in row):
                continue
            data = {}
            for i, key in enumerate(header):
                if key in IMPORT_COLUMNS:
                    data[key] = row[i] if i < len(row) else None
            rows.append(data)
    elif name.endswith(".csv") or name.endswith(".txt"):
        try:
            text = content.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = content.decode("latin-1")
        reader = csv.DictReader(io.StringIO(text))
        if not reader.fieldnames:
            raise HTTPException(status_code=400, detail="CSV has no header row")
        normalized_fields = [f.strip().lower() for f in reader.fieldnames]
        for raw in reader:
            data = {}
            for i, key in enumerate(normalized_fields):
                if key in IMPORT_COLUMNS:
                    original = reader.fieldnames[i]
                    data[key] = raw.get(original)
            rows.append(data)
    else:
        raise HTTPException(status_code=400, detail="Unsupported file type. Use .csv or .xlsx")
    return rows


@api_router.get("/events/{event_id}/guests/import-template")
async def import_template(
    event_id: str,
    pass_type: str = "single",
    user: dict = Depends(get_current_user),
):
    """Returns a CSV template. ?pass_type=single (1 QR = 1 guest) or couple (1 QR = 2 guests)."""
    await _assert_event_exists(event_id, user, require_subadmin=True)
    await _assert_plan_at_least(event_id, "luxury")
    buf = io.StringIO()
    writer = csv.writer(buf)
    if pass_type == "couple":
        # Couple template: includes partner_name; seat_label can be S1+S2 format
        writer.writerow(["name", "vip", "partner_name", "table_name", "seat_label"])
        writer.writerow(["Bpk Ahmad", "vip", "Ibu Siti", "VIP 1", "S1+S2"])
        writer.writerow(["John Doe", "", "Jane Doe", "Table A", "S3+S4"])
        writer.writerow(["Bob Wilson", "", "Sarah", "", ""])
        filename = "guest_import_template_couple.csv"
    else:
        # Single template: 1 QR = 1 guest
        writer.writerow(["name", "vip", "table_name", "seat_label"])
        writer.writerow(["Alice Lim", "vip", "VIP 1", "S1"])
        writer.writerow(["John Doe", "", "Table A", "S3"])
        writer.writerow(["Bob Wilson", "", "", ""])
        filename = "guest_import_template_single.csv"
    return StreamingResponse(
        io.BytesIO(buf.getvalue().encode("utf-8")),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@api_router.post("/events/{event_id}/guests/import")
async def import_guests(
    event_id: str,
    file: UploadFile = File(...),
    user: dict = Depends(get_current_user),
):
    await _assert_event_exists(event_id, user, require_subadmin=True)
    await _assert_plan_at_least(event_id, "luxury")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Empty file")

    rows = _parse_import_file(content, file.filename or "")
    if not rows:
        raise HTTPException(status_code=400, detail="No rows found in file")

    existing = await db.guests.find(
        {"event_id": event_id}, {"_id": 0, "name": 1}
    ).to_list(10000)
    existing_keys = {g.get("name", "").strip().lower() for g in existing}

    tables = await db.tables.find({"event_id": event_id}, {"_id": 0}).to_list(1000)
    tables_by_name = {t["name"].strip().lower(): t for t in tables}

    imported, skipped, errors = 0, 0, []
    docs_to_insert = []
    seen_in_batch = set()

    for idx, row in enumerate(rows, start=2):  # row 1 = header
        name = _normalize(row.get("name"))
        partner_name = _normalize(row.get("partner_name"))
        vip = _parse_bool(row.get("vip"))
        table_name = _normalize(row.get("table_name"))
        seat_label = _normalize(row.get("seat_label"))

        if not name:
            errors.append({"row": idx, "error": "Missing name"})
            continue

        key = name.lower()
        if key in existing_keys or key in seen_in_batch:
            skipped += 1
            continue
        seen_in_batch.add(key)

        table_id = None
        if table_name:
            tnl = table_name.lower()
            if tnl not in tables_by_name:
                # auto-create table
                t_id = str(uuid.uuid4())
                t_doc = {
                    "id": t_id,
                    "event_id": event_id,
                    "name": table_name,
                    "capacity": 10,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                }
                await db.tables.insert_one(t_doc)
                tables_by_name[tnl] = t_doc
            table_id = tables_by_name[tnl]["id"]

        doc = {
            "id": str(uuid.uuid4()),
            "event_id": event_id,
            "name": name,
            "contact": None,
            "partner_name": partner_name or None,
            "status": "invited",
            "table_id": table_id,
            "seat_label": seat_label or None,
            "vip": vip,
            "qr_token": uuid.uuid4().hex,
            "checked_in_at": None,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        docs_to_insert.append(doc)
        imported += 1

    if docs_to_insert:
        await db.guests.insert_many(docs_to_insert)

    imported_ids = [d["id"] for d in docs_to_insert]
    return {"imported": imported, "skipped": skipped, "errors": errors,
            "total_rows": len(rows), "imported_ids": imported_ids}


def _safe_filename(s: str) -> str:
    return re.sub(r"[^A-Za-z0-9_.-]+", "_", s).strip("_") or "guest"


def _guest_filename_base(g: dict, table_name: Optional[str] = None) -> str:
    parts = [_safe_filename(g["name"])]
    if table_name:
        parts.append(_safe_filename(table_name))
    if g.get("seat_label"):
        parts.append(_safe_filename(g["seat_label"]))
    return "_".join(parts)


async def _fetch_guests_for_export(event_id: str, ids: Optional[str]):
    query = {"event_id": event_id}
    if ids:
        id_list = [x.strip() for x in ids.split(",") if x.strip()]
        if id_list:
            query["id"] = {"$in": id_list}
    guests = await db.guests.find(query, {"_id": 0}).to_list(10000)
    if not guests:
        raise HTTPException(status_code=400, detail="No guests to export")
    # Fetch table names so filenames can reference them
    table_ids = {g.get("table_id") for g in guests if g.get("table_id")}
    table_name_by_id = {}
    if table_ids:
        tdocs = await db.tables.find({"id": {"$in": list(table_ids)}}, {"_id": 0}).to_list(1000)
        table_name_by_id = {t["id"]: t["name"] for t in tdocs}
    return guests, table_name_by_id


def _qr_png_bytes(token: str, size: int = 10) -> bytes:
    qr = qrcode.QRCode(box_size=size, border=2, error_correction=qrcode.constants.ERROR_CORRECT_M)
    qr.add_data(token)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@api_router.get("/events/{event_id}/guests/export-qr-zip")
async def export_qr_zip(event_id: str, ids: Optional[str] = None,
                         user: dict = Depends(get_current_user)):
    ev = await _assert_event_exists(event_id, user, require_subadmin=True)
    await _assert_plan_at_least(event_id, "luxury")
    guests, table_name_by_id = await _fetch_guests_for_export(event_id, ids)

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        used_names = {}
        for g in guests:
            base = _guest_filename_base(g, table_name_by_id.get(g.get("table_id")))
            n = used_names.get(base, 0) + 1
            used_names[base] = n
            fname = f"{base}.png" if n == 1 else f"{base}_{n}.png"
            zf.writestr(fname, _qr_png_bytes(g["qr_token"]))
    buf.seek(0)
    ev_name = _safe_filename(ev["name"])
    return StreamingResponse(
        buf, media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{ev_name}_qr_codes.zip"'},
    )


@api_router.get("/events/{event_id}/guests/export-qr-pdf")
async def export_qr_pdf(event_id: str, ids: Optional[str] = None,
                         user: dict = Depends(get_current_user)):
    ev = await _assert_event_exists(event_id, user, require_subadmin=True)
    guests, table_name_by_id = await _fetch_guests_for_export(event_id, ids)

    buf = io.BytesIO()
    page_w, page_h = A4
    c = canvas.Canvas(buf, pagesize=A4)

    cols, rows_per_page = 2, 4
    cell_w = page_w / cols
    cell_h = (page_h - 60) / rows_per_page  # leave space for header

    def draw_header():
        c.setFont("Helvetica-Bold", 14)
        c.drawString(40, page_h - 30, f"{ev['name']} — Guest QR Passes")
        c.setFont("Helvetica", 9)
        c.drawString(40, page_h - 45, f"Total guests: {len(guests)}")
        c.line(40, page_h - 52, page_w - 40, page_h - 52)

    draw_header()
    idx_on_page = 0
    for g in guests:
        col = idx_on_page % cols
        row = idx_on_page // cols
        x = col * cell_w
        y = page_h - 60 - (row + 1) * cell_h
        qr_img = ImageReader(io.BytesIO(_qr_png_bytes(g["qr_token"], size=8)))
        qr_size = min(cell_w, cell_h) * 0.55
        c.drawImage(qr_img, x + 20, y + (cell_h - qr_size) / 2,
                    width=qr_size, height=qr_size, preserveAspectRatio=True, mask="auto")
        tx = x + 30 + qr_size
        ty = y + cell_h - 20
        c.setFont("Helvetica-Bold", 12)
        c.drawString(tx, ty, (g["name"] or "")[:30])
        c.setFont("Helvetica", 9)
        if g.get("contact"):
            ty -= 14
            c.drawString(tx, ty, str(g["contact"])[:35])
        t_name = table_name_by_id.get(g.get("table_id"))
        if t_name:
            ty -= 14
            c.drawString(tx, ty, f"Table: {t_name}")
        if g.get("seat_label"):
            ty -= 14
            c.drawString(tx, ty, f"Seat: {g['seat_label']}")
        ty -= 14
        c.setFont("Helvetica-Oblique", 8)
        c.drawString(tx, ty, f"Status: {g.get('status', 'invited')}")

        idx_on_page += 1
        if idx_on_page >= cols * rows_per_page:
            c.showPage()
            draw_header()
            idx_on_page = 0

    c.save()
    buf.seek(0)
    ev_name = _safe_filename(ev["name"])
    return StreamingResponse(
        buf, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{ev_name}_qr_passes.pdf"'},
    )


@api_router.get("/events/{event_id}/guests/export-qr-cards-pdf")
async def export_qr_cards_pdf(event_id: str, ids: Optional[str] = None,
                               user: dict = Depends(get_current_user)):
    """Premium card layout: 1 guest per A4 page, big QR + name + event branding."""
    ev = await _assert_event_exists(event_id, user, require_subadmin=True)
    await _assert_plan_at_least(event_id, "luxury")
    guests, table_name_by_id = await _fetch_guests_for_export(event_id, ids)

    buf = io.BytesIO()
    page_w, page_h = A4
    c = canvas.Canvas(buf, pagesize=A4)

    for g in guests:
        # Outer card border
        margin = 40
        c.setStrokeColorRGB(0.05, 0.05, 0.07)
        c.setLineWidth(2)
        c.rect(margin, margin, page_w - 2 * margin, page_h - 2 * margin, stroke=1, fill=0)

        # Top bar with event name (filled black band)
        bar_h = 60
        c.setFillColorRGB(0.05, 0.05, 0.07)
        c.rect(margin, page_h - margin - bar_h, page_w - 2 * margin, bar_h, stroke=0, fill=1)
        c.setFillColorRGB(1, 1, 1)
        c.setFont("Helvetica-Bold", 22)
        c.drawCentredString(page_w / 2, page_h - margin - 38, ev["name"][:50])
        c.setFont("Helvetica", 10)
        if ev.get("date") or ev.get("location"):
            sub = " · ".join(filter(None, [ev.get("date"), ev.get("location")]))[:60]
            c.drawCentredString(page_w / 2, page_h - margin - 52, sub)

        # QR code centered
        qr_size = 340
        qr_x = (page_w - qr_size) / 2
        qr_y = (page_h - qr_size) / 2 - 20
        qr_img = ImageReader(io.BytesIO(_qr_png_bytes(g["qr_token"], size=12)))
        c.drawImage(qr_img, qr_x, qr_y, width=qr_size, height=qr_size,
                    preserveAspectRatio=True, mask="auto")

        # Guest name (large)
        c.setFillColorRGB(0.05, 0.05, 0.07)
        c.setFont("Helvetica-Bold", 26)
        c.drawCentredString(page_w / 2, qr_y - 40, (g["name"] or "")[:40])

        # Sub info: table + seat
        details = []
        t_name = table_name_by_id.get(g.get("table_id"))
        if t_name:
            details.append(f"Table: {t_name}")
        if g.get("seat_label"):
            details.append(f"Seat: {g['seat_label']}")
        if details:
            c.setFont("Helvetica", 14)
            c.drawCentredString(page_w / 2, qr_y - 65, " · ".join(details))

        if g.get("contact"):
            c.setFont("Helvetica", 11)
            c.setFillColorRGB(0.32, 0.32, 0.36)
            c.drawCentredString(page_w / 2, qr_y - 88, str(g["contact"])[:60])

        # Bottom strip
        c.setFillColorRGB(0.05, 0.05, 0.07)
        c.setFont("Helvetica-Bold", 9)
        c.drawCentredString(page_w / 2, margin + 18,
                            "PRESENT THIS QR AT THE DOOR · ONE-TIME CHECK-IN")
        c.setFont("Helvetica", 7)
        c.setFillColorRGB(0.6, 0.6, 0.64)
        c.drawCentredString(page_w / 2, margin + 6, g["qr_token"][:32])

        c.showPage()

    c.save()
    buf.seek(0)
    ev_name = _safe_filename(ev["name"])
    return StreamingResponse(
        buf, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{ev_name}_qr_cards.pdf"'},
    )


def _wa_card_png(event_name: str, event_sub: str, guest: dict,
                  table_name: Optional[str]) -> bytes:
    """1080x1080 PNG card ready to send on WhatsApp."""
    W, H = 1080, 1080
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)

    # Try a nicer font, fallback to default
    def font(size, bold=False):
        try:
            path = ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
                    if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
            return ImageFont.truetype(path, size)
        except Exception:
            return ImageFont.load_default()

    # Top dark band
    bar_h = 140
    d.rectangle((0, 0, W, bar_h), fill=(9, 9, 11))
    title = (event_name or "")[:40]
    d.text((W // 2, 50), title, font=font(46, bold=True), fill="white", anchor="mm")
    if event_sub:
        d.text((W // 2, 100), event_sub[:60], font=font(20), fill=(180, 180, 184), anchor="mm")

    # QR centered
    qr = qrcode.QRCode(box_size=14, border=2,
                       error_correction=qrcode.constants.ERROR_CORRECT_M)
    qr.add_data(guest["qr_token"])
    qr.make(fit=True)
    qr_img = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    qr_size = 560
    qr_img = qr_img.resize((qr_size, qr_size))
    qr_x = (W - qr_size) // 2
    qr_y = 200
    img.paste(qr_img, (qr_x, qr_y))

    # Guest name (large, black)
    name = (guest["name"] or "")[:30]
    d.text((W // 2, qr_y + qr_size + 60), name,
           font=font(60, bold=True), fill=(9, 9, 11), anchor="mm")

    # Sub info
    details = []
    if table_name:
        details.append(f"Table: {table_name}")
    if guest.get("seat_label"):
        details.append(f"Seat: {guest['seat_label']}")
    if details:
        d.text((W // 2, qr_y + qr_size + 120),
               " · ".join(details), font=font(28), fill=(60, 60, 68), anchor="mm")

    # Bottom dark band
    d.rectangle((0, H - 80, W, H), fill=(9, 9, 11))
    d.text((W // 2, H - 40),
           "PRESENT THIS QR AT THE DOOR",
           font=font(20, bold=True), fill="white", anchor="mm")

    out = io.BytesIO()
    img.save(out, format="PNG", optimize=True)
    return out.getvalue()


@api_router.get("/events/{event_id}/guests/export-qr-whatsapp-zip")
async def export_qr_whatsapp_zip(event_id: str, ids: Optional[str] = None,
                                  user: dict = Depends(get_current_user)):
    """1080x1080 PNG cards ready to send on WhatsApp, ZIPped."""
    ev = await _assert_event_exists(event_id, user, require_subadmin=True)
    await _assert_plan_at_least(event_id, "luxury")
    guests, table_name_by_id = await _fetch_guests_for_export(event_id, ids)
    event_sub = " · ".join(filter(None, [ev.get("date"), ev.get("location")]))

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        used = {}
        for g in guests:
            base = _guest_filename_base(g, table_name_by_id.get(g.get("table_id")))
            n = used.get(base, 0) + 1
            used[base] = n
            fname = f"{base}_WA.png" if n == 1 else f"{base}_WA_{n}.png"
            png = _wa_card_png(ev["name"], event_sub, g,
                               table_name_by_id.get(g.get("table_id")))
            zf.writestr(fname, png)
    buf.seek(0)
    ev_name = _safe_filename(ev["name"])
    return StreamingResponse(
        buf, media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{ev_name}_whatsapp_cards.zip"'},
    )


@api_router.get("/events/{event_id}/guests/export-attendance-pdf")
async def export_attendance_pdf(event_id: str, mode: str = "combined",
                                 user: dict = Depends(get_current_user)):
    """Export attendance report.
    mode: 'combined' (default) shows both sections, 'attended' only checked-in,
    'not_attended' only invited/confirmed/absent.
    """
    if mode not in ("combined", "attended", "not_attended"):
        raise HTTPException(status_code=400, detail="Invalid mode")
    ev = await _assert_event_exists(event_id, user, require_subadmin=True)
    await _assert_plan_at_least(event_id, "luxury")
    guests = await db.guests.find({"event_id": event_id}, {"_id": 0}).sort("name", 1).to_list(10000)
    tables = await db.tables.find({"event_id": event_id}, {"_id": 0}).to_list(1000)
    table_by_id = {t["id"]: t["name"] for t in tables}

    attended = [g for g in guests if g.get("status") == "checked_in"]
    not_attended = [g for g in guests if g.get("status") != "checked_in"]

    buf = io.BytesIO()
    page_w, page_h = A4
    c = canvas.Canvas(buf, pagesize=A4)

    def draw_page_header(title: str, count_text: str):
        c.setFillColorRGB(0.05, 0.05, 0.07)
        c.rect(0, page_h - 70, page_w, 70, stroke=0, fill=1)
        c.setFillColorRGB(1, 1, 1)
        c.setFont("Helvetica-Bold", 18)
        c.drawString(40, page_h - 30, ev["name"])
        c.setFont("Helvetica", 10)
        c.drawString(40, page_h - 50, title.upper() + " · " + count_text)
        c.setFillColorRGB(0.05, 0.05, 0.07)

    def draw_table_header(y: float):
        c.setFont("Helvetica-Bold", 9)
        c.setFillColorRGB(0.05, 0.05, 0.07)
        c.line(40, y - 2, page_w - 40, y - 2)
        c.drawString(45, y + 4, "NAME")
        c.drawString(220, y + 4, "CONTACT")
        c.drawString(360, y + 4, "TABLE")
        c.drawString(440, y + 4, "SEAT")
        c.drawString(500, y + 4, "TIME")
        c.line(40, y - 2, page_w - 40, y - 2)
        c.setLineWidth(2)
        c.line(40, y - 4, page_w - 40, y - 4)
        c.setLineWidth(1)

    def draw_section(title: str, rows: list):
        nonlocal_y = [page_h - 90]
        draw_page_header(title, f"{len(rows)} guests")
        nonlocal_y[0] = page_h - 100
        draw_table_header(nonlocal_y[0] - 18)
        y = nonlocal_y[0] - 36

        c.setFont("Helvetica", 9)
        for g in rows:
            if y < 60:
                c.showPage()
                draw_page_header(title, f"{len(rows)} guests")
                y = page_h - 100
                draw_table_header(y - 18)
                y -= 36
                c.setFont("Helvetica", 9)

            name = g["name"]
            if g.get("partner_name") is not None:
                pname = g["partner_name"] or "Partner"
                name += f" + {pname}"
            c.drawString(45, y, name[:32])
            c.drawString(220, y, (g.get("contact") or "—")[:24])
            t_name = table_by_id.get(g.get("table_id"), "—")
            c.drawString(360, y, t_name[:15])
            c.drawString(440, y, (g.get("seat_label") or "—")[:10])
            t_in = g.get("checked_in_at")
            if t_in:
                try:
                    dt = datetime.fromisoformat(t_in.replace("Z", "+00:00"))
                    t_in = dt.strftime("%H:%M:%S")
                except Exception:
                    t_in = (t_in or "")[:8]
            else:
                t_in = "—"
            c.drawString(500, y, str(t_in)[:14])
            c.line(40, y - 4, page_w - 40, y - 4)
            c.setStrokeColorRGB(0.9, 0.9, 0.92)
            y -= 18
            c.setStrokeColorRGB(0.05, 0.05, 0.07)

        # Summary
        if y < 80:
            c.showPage()
            y = page_h - 100
        c.setFont("Helvetica-Bold", 10)
        c.drawString(40, y - 20, f"Total {title}: {len(rows)}")

    if mode == "combined":
        draw_section("Attended", attended)
        c.showPage()
        draw_section("Not Attended", not_attended)
    elif mode == "attended":
        draw_section("Attended", attended)
    else:
        draw_section("Not Attended", not_attended)

    c.save()
    buf.seek(0)
    ev_name = _safe_filename(ev["name"])
    fname = f"{ev_name}_attendance_{mode}.pdf"
    return StreamingResponse(
        buf, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )




# ---------- Admin: User Management ----------
class UserCreateIn(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: str = "user"  # "admin" or "user"


class UserUpdateIn(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    password: Optional[str] = None


def _user_doc_to_public(u: dict) -> dict:
    return {
        "id": u["id"],
        "name": u["name"],
        "email": u["email"],
        "role": u.get("role", "user"),
        "created_at": u["created_at"],
    }


@api_router.get("/admin/users")
async def admin_list_users(_admin: dict = Depends(require_admin)):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", 1).to_list(1000)
    return users


@api_router.post("/admin/users")
async def admin_create_user(payload: UserCreateIn, _admin: dict = Depends(require_admin)):
    if payload.role not in ("admin", "user"):
        raise HTTPException(status_code=400, detail="Role must be 'admin' or 'user'")
    if len(payload.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    email = payload.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already exists")
    doc = {
        "id": str(uuid.uuid4()),
        "name": payload.name,
        "email": email,
        "password_hash": hash_password(payload.password),
        "role": payload.role,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    return _user_doc_to_public(doc)


@api_router.put("/admin/users/{user_id}")
async def admin_update_user(user_id: str, payload: UserUpdateIn,
                             admin: dict = Depends(require_admin)):
    target = await db.users.find_one({"id": user_id})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    update = {}
    if payload.name is not None:
        update["name"] = payload.name
    if payload.role is not None:
        if payload.role not in ("admin", "user"):
            raise HTTPException(status_code=400, detail="Invalid role")
        if user_id == admin["id"] and payload.role != "admin":
            raise HTTPException(status_code=400, detail="Cannot demote yourself")
        update["role"] = payload.role
    if payload.password:
        if len(payload.password) < 6:
            raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
        update["password_hash"] = hash_password(payload.password)
    if update:
        await db.users.update_one({"id": user_id}, {"$set": update})
    target = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    return target


@api_router.delete("/admin/users/{user_id}")
async def admin_delete_user(user_id: str, admin: dict = Depends(require_admin)):
    if user_id == admin["id"]:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")
    res = await db.users.delete_one({"id": user_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"ok": True}


# ---------- Event Memberships ----------
class MemberIn(BaseModel):
    user_id: str
    role: str  # "subadmin" | "user"


class MemberRoleUpdate(BaseModel):
    role: str


async def _expand_members(members: list) -> list:
    """Returns members with user details (name, email) merged in."""
    if not members:
        return []
    user_ids = [m["user_id"] for m in members]
    users = await db.users.find(
        {"id": {"$in": user_ids}}, {"_id": 0, "password_hash": 0}
    ).to_list(1000)
    by_id = {u["id"]: u for u in users}
    out = []
    for m in members:
        u = by_id.get(m["user_id"])
        if u:
            out.append({
                "user_id": m["user_id"],
                "role": m.get("role", "user"),
                "name": u["name"],
                "email": u["email"],
                "global_role": u.get("role", "user"),
            })
    return out


@api_router.get("/events/{event_id}/members")
async def list_event_members(event_id: str, user: dict = Depends(get_current_user)):
    ev = await _assert_event_exists(event_id, user)  # any member can see
    members = ev.get("members", []) or []
    return await _expand_members(members)


@api_router.post("/events/{event_id}/members")
async def add_event_member(event_id: str, payload: MemberIn,
                             _admin: dict = Depends(require_admin)):
    if payload.role not in ("subadmin", "user"):
        raise HTTPException(status_code=400, detail="Role must be 'subadmin' or 'user'")
    ev = await db.events.find_one({"id": event_id})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    if PLAN_TIERS.get(ev.get("plan") or "", 0) < PLAN_TIERS["luxury"]:
        raise HTTPException(status_code=403, detail="Team members require the 'luxury' plan.")
    target = await db.users.find_one({"id": payload.user_id})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    members = ev.get("members", []) or []
    # Update if exists, else add
    found = False
    for m in members:
        if m.get("user_id") == payload.user_id:
            m["role"] = payload.role
            found = True
            break
    if not found:
        members.append({"user_id": payload.user_id, "role": payload.role})
    await db.events.update_one({"id": event_id}, {"$set": {"members": members}})
    return await _expand_members(members)


@api_router.put("/events/{event_id}/members/{user_id}")
async def update_event_member(event_id: str, user_id: str, payload: MemberRoleUpdate,
                                _admin: dict = Depends(require_admin)):
    if payload.role not in ("subadmin", "user"):
        raise HTTPException(status_code=400, detail="Invalid role")
    ev = await db.events.find_one({"id": event_id})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    members = ev.get("members", []) or []
    found = False
    for m in members:
        if m.get("user_id") == user_id:
            m["role"] = payload.role
            found = True
            break
    if not found:
        raise HTTPException(status_code=404, detail="Member not found in this event")
    await db.events.update_one({"id": event_id}, {"$set": {"members": members}})
    return await _expand_members(members)


@api_router.delete("/events/{event_id}/members/{user_id}")
async def remove_event_member(event_id: str, user_id: str,
                                _admin: dict = Depends(require_admin)):
    ev = await db.events.find_one({"id": event_id})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    members = ev.get("members", []) or []
    new_members = [m for m in members if m.get("user_id") != user_id]
    if len(new_members) == len(members):
        raise HTTPException(status_code=404, detail="Member not found in this event")
    await db.events.update_one({"id": event_id}, {"$set": {"members": new_members}})
    return {"ok": True}


@api_router.get("/admin/users/{user_id}/memberships")
async def user_memberships(user_id: str, _admin: dict = Depends(require_admin)):
    """Returns list of events this user has membership in, with role and event meta."""
    target = await db.users.find_one({"id": user_id})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    events = await db.events.find(
        {"members.user_id": user_id}, {"_id": 0, "name": 1, "id": 1, "date": 1, "members": 1}
    ).sort("created_at", -1).to_list(1000)
    out = []
    for e in events:
        role = "user"
        for m in e.get("members", []) or []:
            if m.get("user_id") == user_id:
                role = m.get("role", "user")
                break
        out.append({
            "event_id": e["id"],
            "event_name": e["name"],
            "event_date": e.get("date"),
            "role": role,
        })
    return out




# ---------- Boot ----------
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=[],
    allow_origin_regex=".*",
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO,
                    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.events.create_index("owner_id")
    await db.guests.create_index("event_id")
    await db.guests.create_index([("event_id", 1), ("qr_token", 1)])
    await db.tables.create_index("event_id")

    # Seed / sync admin (idempotent — env vars are source of truth)
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@example.com").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    try:
        existing = await db.users.find_one({"email": admin_email})
        if not existing:
            await db.users.insert_one({
                "id": str(uuid.uuid4()),
                "name": "Admin",
                "email": admin_email,
                "password_hash": hash_password(admin_password),
                "role": "admin",
                "created_at": datetime.now(timezone.utc).isoformat(),
            })
            logger.info(f"Seeded admin user: {admin_email}")
        else:
            # Keep admin password in sync with ADMIN_PASSWORD env var so secret changes take effect.
            updates = {}
            if not verify_password(admin_password, existing.get("password_hash", "")):
                updates["password_hash"] = hash_password(admin_password)
            if existing.get("role") != "admin":
                updates["role"] = "admin"
            if updates:
                await db.users.update_one({"id": existing["id"]}, {"$set": updates})
                logger.info(f"Updated admin user {admin_email}: {list(updates.keys())}")
    except Exception as exc:
        # Never let admin seed crash the app on startup.
        logger.exception(f"Admin seed failed for {admin_email}: {exc}")


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
