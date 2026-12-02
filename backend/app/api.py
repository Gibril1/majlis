import hashlib
import hmac
import io
import os
import re
import secrets
import time
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from pathlib import Path

import cloudinary.uploader
from argon2 import PasswordHasher
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from app.models import Admin, AdminScholar, Audit, Base, Collection, LoginSession, Recording, Scholar

load_dotenv()
BASE_DIR = Path(__file__).resolve().parents[1]
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'library.db'}")
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+psycopg://", 1)
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)
hasher = PasswordHasher()
MEDIA_DIR = Path(os.getenv("MEDIA_DIR", str(BASE_DIR / "media")))
MEDIA_DIR.mkdir(parents=True, exist_ok=True)
SECRET = os.getenv("APP_SECRET", "")
ORIGINS = [item.strip() for item in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if item.strip()]
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"
LOGIN_ATTEMPTS = []


class Named(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    bio: str = ""


class CollectionInput(BaseModel):
    scholar_id: int
    title: str = Field(min_length=1, max_length=200)
    description: str = ""


class RecordingInput(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = ""
    topic: str = ""
    language: str = ""
    recorded_date: str = ""
    published: bool = False
    downloadable: bool = True


class LoginInput(BaseModel):
    pin: str


class AdminInput(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    scholar_ids: list[int] = []


class PermissionsInput(BaseModel):
    scholar_ids: list[int]


def db_session():
    with SessionLocal() as db:
        yield db


def pin_index(pin):
    return hmac.new(SECRET.encode(), pin.encode(), hashlib.sha256).hexdigest()


def make_pin(db):
    while True:
        pin = f"{secrets.randbelow(1000000):06d}"
        if not db.scalar(select(Admin).where(Admin.pin_index == pin_index(pin))):
            return pin


def audit(db, actor, action, detail):
    db.add(Audit(actor=actor, action=action, detail=detail))


@asynccontextmanager
async def lifespan(app):
    if len(SECRET) < 32:
        raise RuntimeError("Set APP_SECRET to a random value of at least 32 characters")
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if not db.scalar(select(Admin).where(Admin.primary.is_(True))):
            pin = os.getenv("BOOTSTRAP_PIN", "")
            if not re.fullmatch(r"[0-9]{6}", pin):
                raise RuntimeError("Set BOOTSTRAP_PIN to six digits to create the first admin")
            name = os.getenv("BOOTSTRAP_NAME", "Primary admin")
            db.add(Admin(name=name, pin_index=pin_index(pin), pin_hash=hasher.hash(pin), primary=True))
            audit(db, name, "admin.created", "Initial primary admin created")
            db.commit()
    yield


app = FastAPI(title="Community Audio Library", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
app.mount("/media", StaticFiles(directory=str(MEDIA_DIR)), name="media")


@app.middleware("http")
async def protect_origin(request, call_next):
    origin = request.headers.get("origin")
    if request.method not in ("GET", "HEAD", "OPTIONS") and origin and origin not in ORIGINS:
        return Response(status_code=403, content="Origin not allowed")
    return await call_next(request)


def current_admin(request: Request, db: Session = Depends(db_session)):
    token = request.cookies.get("session", "")
    session = db.get(LoginSession, hashlib.sha256(token.encode()).hexdigest()) if token else None
    admin = db.get(Admin, session.admin_id) if session and session.expires_at > datetime.utcnow() else None
    if not admin or not admin.active:
        raise HTTPException(401, "Please sign in")
    return admin


def primary_admin(admin: Admin = Depends(current_admin)):
    if not admin.primary:
        raise HTTPException(403, "Primary admin access required")
    return admin


def require_scholar(db, admin, scholar_id):
    if not db.get(Scholar, scholar_id):
        raise HTTPException(404, "Scholar not found")
    if not admin.primary and not db.get(AdminScholar, (admin.id, scholar_id)):
        audit(db, admin.name, "access.denied", f"Scholar {scholar_id}")
        db.commit()
        raise HTTPException(403, "You cannot manage this scholar")


def serialize_admin(db, admin):
    ids = list(db.scalars(select(AdminScholar.scholar_id).where(AdminScholar.admin_id == admin.id)))
    return {"id": admin.id, "name": admin.name, "primary": admin.primary, "active": admin.active, "scholar_ids": ids}


def serialize_scholar(item):
    return {"id": item.id, "name": item.name, "bio": item.bio}


def serialize_collection(item):
    return {"id": item.id, "scholar_id": item.scholar_id, "title": item.title, "description": item.description}


def serialize_recording(item):
    return {"id": item.id, "collection_id": item.collection_id, "title": item.title, "description": item.description, "topic": item.topic, "language": item.language, "recorded_date": item.recorded_date, "audio_url": item.audio_url, "published": item.published, "downloadable": item.downloadable, "created_at": item.created_at.isoformat()}


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/login")
def login(data: LoginInput, response: Response, db: Session = Depends(db_session)):
    now = time.monotonic()
    LOGIN_ATTEMPTS[:] = [attempt for attempt in LOGIN_ATTEMPTS if now - attempt < 60]
    if len(LOGIN_ATTEMPTS) >= 10:
        raise HTTPException(429, "Too many attempts. Try again in a minute.")
    LOGIN_ATTEMPTS.append(now)
    admin = db.scalar(select(Admin).where(Admin.pin_index == pin_index(data.pin))) if re.fullmatch(r"[0-9]{6}", data.pin) else None
    if not admin or not admin.active:
        raise HTTPException(401, "Invalid PIN")
    try:
        hasher.verify(admin.pin_hash, data.pin)
    except Exception:
        raise HTTPException(401, "Invalid PIN")
    token = secrets.token_urlsafe(32)
    db.add(LoginSession(token_hash=hashlib.sha256(token.encode()).hexdigest(), admin_id=admin.id, expires_at=datetime.utcnow() + timedelta(hours=12)))
    audit(db, admin.name, "admin.login", "Signed in")
    db.commit()
    response.set_cookie("session", token, httponly=True, secure=COOKIE_SECURE, samesite="none" if COOKIE_SECURE else "lax", max_age=43200, path="/")
    return serialize_admin(db, admin)


@app.post("/api/logout")
def logout(request: Request, response: Response, admin: Admin = Depends(current_admin), db: Session = Depends(db_session)):
    token_hash = hashlib.sha256(request.cookies.get("session", "").encode()).hexdigest()
    session = db.get(LoginSession, token_hash)
    if session:
        db.delete(session)
    audit(db, admin.name, "admin.logout", "Signed out")
    db.commit()
    response.delete_cookie("session", path="/")
    return {"ok": True}


@app.get("/api/me")
def me(admin: Admin = Depends(current_admin), db: Session = Depends(db_session)):
    return serialize_admin(db, admin)


@app.get("/api/library")
def library(db: Session = Depends(db_session)):
    recordings = list(db.scalars(select(Recording).where(Recording.published.is_(True)).order_by(Recording.created_at.desc())))
    collections = list(db.scalars(select(Collection)))
    scholars = list(db.scalars(select(Scholar).order_by(Scholar.name)))
    return {"scholars": [serialize_scholar(item) for item in scholars], "collections": [serialize_collection(item) for item in collections], "recordings": [serialize_recording(item) for item in recordings]}


@app.get("/api/recordings/{recording_id}/download")
def download_recording(recording_id: int, db: Session = Depends(db_session)):
    recording = db.get(Recording, recording_id)
    if not recording or not recording.published or not recording.downloadable:
        raise HTTPException(404, "Recording not available for download")
    if recording.storage == "cloudinary":
        return RedirectResponse(recording.audio_url.replace("/video/upload/", "/video/upload/fl_attachment/", 1))
    return FileResponse(MEDIA_DIR / f"{recording.asset_id}.mp3", media_type="audio/mpeg", filename=f"recording-{recording.id}.mp3")


@app.get("/api/admin/library")
def admin_library(admin: Admin = Depends(current_admin), db: Session = Depends(db_session)):
    scholars = list(db.scalars(select(Scholar).order_by(Scholar.name)))
    if not admin.primary:
        permitted = set(db.scalars(select(AdminScholar.scholar_id).where(AdminScholar.admin_id == admin.id)))
        scholars = [scholar for scholar in scholars if scholar.id in permitted]
    collections = list(db.scalars(select(Collection).where(Collection.scholar_id.in_([item.id for item in scholars]))))
    recordings = list(db.scalars(select(Recording).where(Recording.collection_id.in_([item.id for item in collections])).order_by(Recording.created_at.desc())))
    return {"scholars": [serialize_scholar(item) for item in scholars], "collections": [serialize_collection(item) for item in collections], "recordings": [serialize_recording(item) for item in recordings]}


@app.post("/api/admin/scholars")
def create_scholar(data: Named, admin: Admin = Depends(primary_admin), db: Session = Depends(db_session)):
    scholar = Scholar(name=data.name.strip(), bio=data.bio.strip())
    if not scholar.name:
        raise HTTPException(400, "Name is required")
    db.add(scholar)
    db.flush()
    audit(db, admin.name, "scholar.created", f"{scholar.name} (#{scholar.id})")
    db.commit()
    return serialize_scholar(scholar)


@app.put("/api/admin/scholars/{scholar_id}")
def edit_scholar(scholar_id: int, data: Named, admin: Admin = Depends(current_admin), db: Session = Depends(db_session)):
    require_scholar(db, admin, scholar_id)
    scholar = db.get(Scholar, scholar_id)
    old_name = scholar.name
    scholar.name, scholar.bio = data.name.strip(), data.bio.strip()
    if not scholar.name:
        raise HTTPException(400, "Name is required")
    audit(db, admin.name, "scholar.updated", f"#{scholar_id}: {old_name} -> {scholar.name}")
    db.commit()
    return serialize_scholar(scholar)


@app.post("/api/admin/collections")
def create_collection(data: CollectionInput, admin: Admin = Depends(current_admin), db: Session = Depends(db_session)):
    require_scholar(db, admin, data.scholar_id)
    collection = Collection(scholar_id=data.scholar_id, title=data.title.strip(), description=data.description.strip())
    if not collection.title:
        raise HTTPException(400, "Title is required")
    db.add(collection)
    db.flush()
    audit(db, admin.name, "collection.created", f"{collection.title} (#{collection.id}, scholar #{collection.scholar_id})")
    db.commit()
    return serialize_collection(collection)


@app.put("/api/admin/collections/{collection_id}")
def edit_collection(collection_id: int, data: CollectionInput, admin: Admin = Depends(current_admin), db: Session = Depends(db_session)):
    collection = db.get(Collection, collection_id)
    if not collection:
        raise HTTPException(404, "Collection not found")
    require_scholar(db, admin, collection.scholar_id)
    if data.scholar_id != collection.scholar_id:
        raise HTTPException(400, "Moving collections is not supported")
    old_title = collection.title
    collection.title, collection.description = data.title.strip(), data.description.strip()
    if not collection.title:
        raise HTTPException(400, "Title is required")
    audit(db, admin.name, "collection.updated", f"#{collection_id}: {old_title} -> {collection.title}")
    db.commit()
    return serialize_collection(collection)


@app.delete("/api/admin/collections/{collection_id}")
def delete_collection(collection_id: int, admin: Admin = Depends(current_admin), db: Session = Depends(db_session)):
    collection = db.get(Collection, collection_id)
    if not collection:
        raise HTTPException(404, "Collection not found")
    require_scholar(db, admin, collection.scholar_id)
    if db.scalar(select(Recording.id).where(Recording.collection_id == collection_id)):
        raise HTTPException(400, "Remove recordings before deleting this collection")
    audit(db, admin.name, "collection.deleted", f"{collection.title} (#{collection_id})")
    db.delete(collection)
    db.commit()
    return {"ok": True}


@app.post("/api/admin/recordings")
def upload_recording(collection_id: int = Form(...), title: str = Form(...), description: str = Form(""), topic: str = Form(""), language: str = Form(""), recorded_date: str = Form(""), downloadable: bool = Form(True), file: UploadFile = File(...), admin: Admin = Depends(current_admin), db: Session = Depends(db_session)):
    collection = db.get(Collection, collection_id)
    if not collection:
        raise HTTPException(404, "Collection not found")
    require_scholar(db, admin, collection.scholar_id)
    if not title.strip() or len(title) > 200 or not file.filename or not file.filename.lower().endswith(".mp3"):
        raise HTTPException(400, "A title and an MP3 file are required")
    content = file.file.read(50 * 1024 * 1024 + 1)
    if not content or len(content) > 50 * 1024 * 1024:
        raise HTTPException(400, "Audio must be between 1 byte and 50 MB")
    if not (content.startswith(b"ID3") or (content[0] == 0xff and len(content) > 1 and content[1] & 0xe0 == 0xe0)):
        raise HTTPException(400, "The file is not a recognized MP3")
    asset_id = secrets.token_hex(16)
    if os.getenv("CLOUDINARY_URL"):
        try:
            result = cloudinary.uploader.upload(io.BytesIO(content), resource_type="video", public_id=f"community-audio/{asset_id}", overwrite=False)
        except Exception:
            raise HTTPException(502, "Audio upload failed. Check Cloudinary configuration and try again.")
        audio_url, asset_id, storage = result["secure_url"], result["public_id"], "cloudinary"
    else:
        (MEDIA_DIR / f"{asset_id}.mp3").write_bytes(content)
        audio_url, storage = f"/media/{asset_id}.mp3", "local"
    recording = Recording(collection_id=collection_id, title=title.strip(), description=description.strip(), topic=topic.strip(), language=language.strip(), recorded_date=recorded_date, downloadable=downloadable, audio_url=audio_url, asset_id=asset_id, storage=storage)
    db.add(recording)
    db.flush()
    audit(db, admin.name, "recording.created", f"{recording.title} (#{recording.id}, collection #{collection_id})")
    db.commit()
    return serialize_recording(recording)


def managed_recording(db, admin, recording_id):
    recording = db.get(Recording, recording_id)
    if not recording:
        raise HTTPException(404, "Recording not found")
    collection = db.get(Collection, recording.collection_id)
    require_scholar(db, admin, collection.scholar_id)
    return recording


@app.put("/api/admin/recordings/{recording_id}")
def edit_recording(recording_id: int, data: RecordingInput, admin: Admin = Depends(current_admin), db: Session = Depends(db_session)):
    recording = managed_recording(db, admin, recording_id)
    if not data.title.strip():
        raise HTTPException(400, "Title is required")
    old_state = f"{recording.title}, published={recording.published}, downloadable={recording.downloadable}"
    for key, value in data.model_dump().items():
        setattr(recording, key, value.strip() if isinstance(value, str) else value)
    audit(db, admin.name, "recording.updated", f"#{recording_id}: {old_state} -> {recording.title}, published={recording.published}, downloadable={recording.downloadable}")
    db.commit()
    return serialize_recording(recording)


@app.delete("/api/admin/recordings/{recording_id}")
def delete_recording(recording_id: int, admin: Admin = Depends(current_admin), db: Session = Depends(db_session)):
    recording = managed_recording(db, admin, recording_id)
    try:
        if recording.storage == "cloudinary":
            result = cloudinary.uploader.destroy(recording.asset_id, resource_type="video", invalidate=True)
            if result.get("result") not in ("ok", "not found"):
                raise RuntimeError("Cloudinary deletion failed")
        else:
            (MEDIA_DIR / f"{recording.asset_id}.mp3").unlink(missing_ok=True)
    except Exception:
        raise HTTPException(502, "Could not remove audio from storage")
    audit(db, admin.name, "recording.deleted", f"{recording.title} (#{recording_id})")
    db.delete(recording)
    db.commit()
    return {"ok": True}


@app.get("/api/admin/admins")
def list_admins(admin: Admin = Depends(primary_admin), db: Session = Depends(db_session)):
    return [serialize_admin(db, item) for item in db.scalars(select(Admin).order_by(Admin.id))]


@app.post("/api/admin/admins")
def create_admin(data: AdminInput, admin: Admin = Depends(primary_admin), db: Session = Depends(db_session)):
    if not data.name.strip():
        raise HTTPException(400, "Name is required")
    for scholar_id in set(data.scholar_ids):
        if not db.get(Scholar, scholar_id):
            raise HTTPException(400, "Unknown scholar")
    pin = make_pin(db)
    target = Admin(name=data.name.strip(), pin_index=pin_index(pin), pin_hash=hasher.hash(pin), primary=False)
    db.add(target)
    db.flush()
    for scholar_id in set(data.scholar_ids):
        db.add(AdminScholar(admin_id=target.id, scholar_id=scholar_id))
    audit(db, admin.name, "admin.created", f"{target.name} (#{target.id}), scholars {sorted(set(data.scholar_ids))}")
    db.commit()
    return {"admin": serialize_admin(db, target), "pin": pin}


@app.put("/api/admin/admins/{admin_id}/permissions")
def set_permissions(admin_id: int, data: PermissionsInput, admin: Admin = Depends(primary_admin), db: Session = Depends(db_session)):
    target = db.get(Admin, admin_id)
    if not target or target.primary:
        raise HTTPException(400, "Cannot change this account")
    for scholar_id in set(data.scholar_ids):
        if not db.get(Scholar, scholar_id):
            raise HTTPException(400, "Unknown scholar")
    old_ids = list(db.scalars(select(AdminScholar.scholar_id).where(AdminScholar.admin_id == admin_id)))
    for assignment in db.scalars(select(AdminScholar).where(AdminScholar.admin_id == admin_id)):
        db.delete(assignment)
    db.flush()
    for scholar_id in set(data.scholar_ids):
        db.add(AdminScholar(admin_id=admin_id, scholar_id=scholar_id))
    audit(db, admin.name, "admin.permissions", f"{target.name} (#{admin_id}): {sorted(old_ids)} -> {sorted(set(data.scholar_ids))}")
    db.commit()
    return serialize_admin(db, target)


@app.post("/api/admin/admins/{admin_id}/reset-pin")
def reset_pin(admin_id: int, admin: Admin = Depends(primary_admin), db: Session = Depends(db_session)):
    target = db.get(Admin, admin_id)
    if not target or target.primary:
        raise HTTPException(400, "Cannot reset this account")
    pin = make_pin(db)
    target.pin_index, target.pin_hash = pin_index(pin), hasher.hash(pin)
    for session in db.scalars(select(LoginSession).where(LoginSession.admin_id == admin_id)):
        db.delete(session)
    audit(db, admin.name, "admin.pin_reset", f"{target.name} (#{admin_id})")
    db.commit()
    return {"pin": pin}


@app.post("/api/admin/admins/{admin_id}/disable")
def disable_admin(admin_id: int, admin: Admin = Depends(primary_admin), db: Session = Depends(db_session)):
    target = db.get(Admin, admin_id)
    if not target or target.primary:
        raise HTTPException(400, "Cannot disable this account")
    target.active = False
    for session in db.scalars(select(LoginSession).where(LoginSession.admin_id == admin_id)):
        db.delete(session)
    audit(db, admin.name, "admin.disabled", f"{target.name} (#{admin_id})")
    db.commit()
    return {"ok": True}


@app.get("/api/admin/audit")
def audit_log(admin: Admin = Depends(primary_admin), db: Session = Depends(db_session)):
    events = db.scalars(select(Audit).order_by(Audit.id.desc()).limit(200))
    return [{"id": event.id, "actor": event.actor, "action": event.action, "detail": event.detail, "created_at": event.created_at.isoformat()} for event in events]