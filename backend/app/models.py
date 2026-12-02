from datetime import datetime
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import declarative_base

Base = declarative_base()


class Admin(Base):
    __tablename__ = "admins"
    id = Column(Integer, primary_key=True)
    name = Column(String(100), nullable=False)
    pin_index = Column(String(64), unique=True, nullable=False)
    pin_hash = Column(String(255), nullable=False)
    primary = Column(Boolean, default=False, nullable=False)
    active = Column(Boolean, default=True, nullable=False)


class AdminScholar(Base):
    __tablename__ = "admin_scholars"
    admin_id = Column(Integer, ForeignKey("admins.id"), primary_key=True)
    scholar_id = Column(Integer, ForeignKey("scholars.id"), primary_key=True)


class LoginSession(Base):
    __tablename__ = "sessions"
    token_hash = Column(String(64), primary_key=True)
    admin_id = Column(Integer, ForeignKey("admins.id"), nullable=False)
    expires_at = Column(DateTime, nullable=False)


class Scholar(Base):
    __tablename__ = "scholars"
    id = Column(Integer, primary_key=True)
    name = Column(String(150), nullable=False)
    bio = Column(Text, default="", nullable=False)


class Collection(Base):
    __tablename__ = "collections"
    id = Column(Integer, primary_key=True)
    scholar_id = Column(Integer, ForeignKey("scholars.id"), nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(Text, default="", nullable=False)


class Recording(Base):
    __tablename__ = "recordings"
    id = Column(Integer, primary_key=True)
    collection_id = Column(Integer, ForeignKey("collections.id"), nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(Text, default="", nullable=False)
    topic = Column(String(100), default="", nullable=False)
    language = Column(String(100), default="", nullable=False)
    recorded_date = Column(String(10), default="", nullable=False)
    audio_url = Column(Text, nullable=False)
    asset_id = Column(Text, nullable=False)
    storage = Column(String(20), nullable=False)
    published = Column(Boolean, default=False, nullable=False)
    downloadable = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Audit(Base):
    __tablename__ = "audit"
    id = Column(Integer, primary_key=True)
    actor = Column(String(100), nullable=False)
    action = Column(String(100), nullable=False)
    detail = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)