"""Ölçümlerin kalıcı kaydı. DATABASE_URL verilmezse yerel SQLite dosyası kullanılır."""
import os, datetime as dt
from sqlalchemy import create_engine, String, Float, Integer, DateTime, Index, JSON, delete, select
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, Session
engine=create_engine(os.getenv('DATABASE_URL','sqlite:///medpulse.db'),pool_pre_ping=True)
class Base(DeclarativeBase): pass
class Reading(Base):
    __tablename__='department_readings'; __table_args__=(Index('ix_reading_lookup','hospital','department','at'),)
    id:Mapped[int]=mapped_column(primary_key=True); at:Mapped[dt.datetime]=mapped_column(DateTime(timezone=True)); hospital:Mapped[str]=mapped_column(String(32)); department:Mapped[str]=mapped_column(String(32))
    waiting:Mapped[int]=mapped_column(Integer); in_service:Mapped[int]=mapped_column(Integer); occupancy:Mapped[float]=mapped_column(Float)
class Prediction(Base):
    __tablename__='predictions'; __table_args__=(Index('ix_prediction_lookup','hospital','at'),)
    id:Mapped[int]=mapped_column(primary_key=True); at:Mapped[dt.datetime]=mapped_column(DateTime(timezone=True)); hospital:Mapped[str]=mapped_column(String(32)); horizon_min:Mapped[int]=mapped_column(Integer); occupancy:Mapped[float]=mapped_column(Float)
class AlertRow(Base):
    __tablename__='alerts'
    id:Mapped[int]=mapped_column(primary_key=True); at:Mapped[dt.datetime]=mapped_column(DateTime(timezone=True)); hospital:Mapped[str]=mapped_column(String(32),index=True); code:Mapped[str]=mapped_column(String(48)); level:Mapped[str]=mapped_column(String(12)); text:Mapped[str]=mapped_column(String(400))
class HospitalRow(Base):
    __tablename__='custom_hospitals'
    id:Mapped[str]=mapped_column(String(32),primary_key=True); config:Mapped[dict]=mapped_column(JSON)
def hospitals():
    with Session(engine) as s: return [r.config for r in s.scalars(select(HospitalRow).order_by(HospitalRow.id))]
def save_hospitals(l):
    with Session(engine) as s: s.execute(delete(HospitalRow)); s.add_all([HospitalRow(id=h['id'],config=h) for h in l]); s.commit()
def init(): Base.metadata.create_all(engine)
def save(snap,seen):
    at=dt.datetime.fromtimestamp(snap['t']/1000,dt.timezone.utc); rows=[]
    for h in snap['hospitals'].values():
        rows+=[Reading(at=at,hospital=h['id'],department=k,waiting=d['waiting'],in_service=d['inService'],occupancy=d['occ']) for k,d in h['depts'].items()]
        rows+=[Prediction(at=at,hospital=h['id'],horizon_min=f['h'],occupancy=f['v']) for f in h['forecast']]
        now={a['id'] for a in h['alerts']}; rows+=[AlertRow(at=at,hospital=h['id'],code=a['id'],level=a['level'],text=a['text']) for a in h['alerts'] if a['id'] not in seen.get(h['id'],set())]; seen[h['id']]=now
    with Session(engine) as s: s.add_all(rows); s.commit()
def readings(hosp,dept,limit):
    with Session(engine) as s: return [dict(at=r.at.isoformat(),waiting=r.waiting,inService=r.in_service,occ=r.occupancy) for r in s.scalars(select(Reading).where(Reading.hospital==hosp,Reading.department==dept).order_by(Reading.at.desc()).limit(limit))][::-1]
