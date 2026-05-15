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

from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, status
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
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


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


class EventIn(BaseModel):
    name: str
    date: Optional[str] = None
    location: Optional[str] = None
    logo_url: Optional[str] = None
    description: Optional[str] = None


class Event(EventIn):
    id: str
    owner_id: str
    created_at: datetime


class GuestIn(BaseModel):
    name: str
    contact: Optional[str] = None
    table_id: Optional[str] = None
    seat_label: Optional[str] = None


class GuestUpdate(BaseModel):
    name: Optional[str] = None
    contact: Optional[str] = None
    status: Optional[str] = None  # invited | confirmed | checked_in
    table_id: Optional[str] = None
    seat_label: Optional[str] = None


class Guest(BaseModel):
    id: str
    event_id: str
    name: str
    contact: Optional[str] = None
    status: str = "invited"
    table_id: Optional[str] = None
    seat_label: Optional[str] = None
    qr_token: str
    checked_in_at: Optional[datetime] = None
    created_at: datetime


class TableIn(BaseModel):
    name: str
    capacity: int = 8


class Table(TableIn):
    id: str
    event_id: str
    created_at: datetime


class CheckInIn(BaseModel):
    qr_token: str


# ---------- Auth Endpoints ----------
@api_router.post("/auth/register")
async def register(payload: RegisterIn, response: Response):
    email = payload.email.lower()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "name": payload.name,
        "email": email,
        "password_hash": hash_password(payload.password),
        "role": "organizer",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)
    access = create_access_token(user_id, email)
    refresh = create_refresh_token(user_id)
    set_auth_cookies(response, access, refresh)
    return {
        "id": user_id, "name": payload.name, "email": email,
        "role": "organizer", "created_at": user_doc["created_at"],
    }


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


# ---------- Events ----------
@api_router.post("/events", response_model=Event)
async def create_event(payload: EventIn, user: dict = Depends(get_current_user)):
    ev_id = str(uuid.uuid4())
    doc = {
        "id": ev_id,
        "owner_id": user["id"],
        "name": payload.name,
        "date": payload.date,
        "location": payload.location,
        "logo_url": payload.logo_url,
        "description": payload.description,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.events.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/events", response_model=List[Event])
async def list_events(user: dict = Depends(get_current_user)):
    cur = db.events.find({"owner_id": user["id"]}, {"_id": 0}).sort("created_at", -1)
    return await cur.to_list(1000)


@api_router.get("/events/{event_id}", response_model=Event)
async def get_event(event_id: str, user: dict = Depends(get_current_user)):
    ev = await db.events.find_one({"id": event_id, "owner_id": user["id"]}, {"_id": 0})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    return ev


@api_router.put("/events/{event_id}", response_model=Event)
async def update_event(event_id: str, payload: EventIn, user: dict = Depends(get_current_user)):
    ev = await db.events.find_one({"id": event_id, "owner_id": user["id"]})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    update = {k: v for k, v in payload.model_dump().items() if v is not None}
    await db.events.update_one({"id": event_id}, {"$set": update})
    ev = await db.events.find_one({"id": event_id}, {"_id": 0})
    return ev


@api_router.delete("/events/{event_id}")
async def delete_event(event_id: str, user: dict = Depends(get_current_user)):
    ev = await db.events.find_one({"id": event_id, "owner_id": user["id"]})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    await db.events.delete_one({"id": event_id})
    await db.guests.delete_many({"event_id": event_id})
    await db.tables.delete_many({"event_id": event_id})
    return {"ok": True}


# ---------- Helper ----------
async def _assert_event_owner(event_id: str, user: dict):
    ev = await db.events.find_one({"id": event_id, "owner_id": user["id"]})
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")
    return ev


# ---------- Tables ----------
@api_router.post("/events/{event_id}/tables", response_model=Table)
async def create_table(event_id: str, payload: TableIn, user: dict = Depends(get_current_user)):
    await _assert_event_owner(event_id, user)
    t_id = str(uuid.uuid4())
    doc = {
        "id": t_id, "event_id": event_id,
        "name": payload.name, "capacity": payload.capacity,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.tables.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/events/{event_id}/tables", response_model=List[Table])
async def list_tables(event_id: str, user: dict = Depends(get_current_user)):
    await _assert_event_owner(event_id, user)
    cur = db.tables.find({"event_id": event_id}, {"_id": 0}).sort("created_at", 1)
    return await cur.to_list(1000)


@api_router.delete("/events/{event_id}/tables/{table_id}")
async def delete_table(event_id: str, table_id: str, user: dict = Depends(get_current_user)):
    await _assert_event_owner(event_id, user)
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
    await _assert_event_owner(event_id, user)
    g_id = str(uuid.uuid4())
    doc = {
        "id": g_id,
        "event_id": event_id,
        "name": payload.name,
        "contact": payload.contact,
        "status": "invited",
        "table_id": payload.table_id,
        "seat_label": payload.seat_label,
        "qr_token": uuid.uuid4().hex,
        "checked_in_at": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.guests.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/events/{event_id}/guests", response_model=List[Guest])
async def list_guests(event_id: str, user: dict = Depends(get_current_user)):
    await _assert_event_owner(event_id, user)
    cur = db.guests.find({"event_id": event_id}, {"_id": 0}).sort("created_at", 1)
    return await cur.to_list(5000)


@api_router.put("/events/{event_id}/guests/{guest_id}", response_model=Guest)
async def update_guest(event_id: str, guest_id: str, payload: GuestUpdate,
                       user: dict = Depends(get_current_user)):
    await _assert_event_owner(event_id, user)
    update = {k: v for k, v in payload.model_dump().items() if v is not None}
    if "status" in update and update["status"] not in ("invited", "confirmed", "checked_in", "absent"):
        raise HTTPException(status_code=400, detail="Invalid status")
    if "status" in update and update["status"] == "checked_in":
        update["checked_in_at"] = datetime.now(timezone.utc).isoformat()
    res = await db.guests.update_one({"id": guest_id, "event_id": event_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Guest not found")
    g = await db.guests.find_one({"id": guest_id}, {"_id": 0})
    return g


@api_router.delete("/events/{event_id}/guests/{guest_id}")
async def delete_guest(event_id: str, guest_id: str, user: dict = Depends(get_current_user)):
    await _assert_event_owner(event_id, user)
    res = await db.guests.delete_one({"id": guest_id, "event_id": event_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Guest not found")
    return {"ok": True}


@api_router.post("/events/{event_id}/check-in", response_model=Guest)
async def check_in(event_id: str, payload: CheckInIn, user: dict = Depends(get_current_user)):
    await _assert_event_owner(event_id, user)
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
    await _assert_event_owner(event_id, user)
    total = await db.guests.count_documents({"event_id": event_id})
    checked_in = await db.guests.count_documents({"event_id": event_id, "status": "checked_in"})
    confirmed = await db.guests.count_documents({"event_id": event_id, "status": "confirmed"})
    invited = await db.guests.count_documents({"event_id": event_id, "status": "invited"})
    tables = await db.tables.count_documents({"event_id": event_id})
    return {
        "total": total, "checked_in": checked_in,
        "confirmed": confirmed, "invited": invited, "tables": tables,
    }


# ---------- Boot ----------
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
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

    # Seed admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@example.com").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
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


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
