import aiosqlite
import os
from pathlib import Path

DB_DIR = Path(__file__).resolve().parent.parent / "data"
DB_PATH = DB_DIR / "market_eye.db"


async def get_db() -> aiosqlite.Connection:
    db = await aiosqlite.connect(str(DB_PATH))
    db.row_factory = aiosqlite.Row
    await db.execute("PRAGMA foreign_keys = ON")
    return db


async def init_db():
    os.makedirs(DB_DIR, exist_ok=True)
    db = await get_db()
    try:
        await db.executescript("""
            CREATE TABLE IF NOT EXISTS businesses (
                id TEXT PRIMARY KEY,
                company_name TEXT NOT NULL,
                domain TEXT,
                industry TEXT,
                product_service TEXT NOT NULL,
                ideal_customer TEXT,
                operating_geo TEXT,
                created_at TIMESTAMP,
                updated_at TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS competitors (
                id TEXT PRIMARY KEY,
                business_id TEXT NOT NULL,
                name TEXT NOT NULL,
                website TEXT,
                confirmed BOOLEAN DEFAULT FALSE,
                created_at TIMESTAMP,
                FOREIGN KEY (business_id) REFERENCES businesses(id)
            );

            CREATE TABLE IF NOT EXISTS signals (
                id TEXT PRIMARY KEY,
                business_id TEXT NOT NULL,
                signal_type TEXT NOT NULL,
                enabled BOOLEAN DEFAULT TRUE,
                created_at TIMESTAMP,
                FOREIGN KEY (business_id) REFERENCES businesses(id)
            );

            CREATE TABLE IF NOT EXISTS competitor_sources (
                id TEXT PRIMARY KEY,
                competitor_id TEXT NOT NULL,
                signal_type TEXT NOT NULL,
                url TEXT NOT NULL,
                confirmed BOOLEAN DEFAULT FALSE,
                created_at TIMESTAMP,
                FOREIGN KEY (competitor_id) REFERENCES competitors(id)
            );

            CREATE TABLE IF NOT EXISTS monitoring_config (
                id TEXT PRIMARY KEY,
                business_id TEXT NOT NULL,
                meaningful_threshold_json TEXT,
                digest_cadence TEXT DEFAULT 'weekly',
                digest_channel TEXT DEFAULT 'in_app',
                created_at TIMESTAMP,
                updated_at TIMESTAMP,
                FOREIGN KEY (business_id) REFERENCES businesses(id)
            );
        """)
        await db.commit()
    finally:
        await db.close()
