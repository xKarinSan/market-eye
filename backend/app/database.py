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

            CREATE TABLE IF NOT EXISTS competitor_snapshots (
                id TEXT PRIMARY KEY,
                competitor_id TEXT NOT NULL,
                source_id TEXT NOT NULL,
                signal_type TEXT NOT NULL,
                content_hash TEXT NOT NULL,
                content_text TEXT NOT NULL,
                captured_at TIMESTAMP NOT NULL,
                is_current BOOLEAN DEFAULT TRUE,
                FOREIGN KEY (competitor_id) REFERENCES competitors(id),
                FOREIGN KEY (source_id) REFERENCES competitor_sources(id)
            );

            CREATE TABLE IF NOT EXISTS run_log (
                id TEXT PRIMARY KEY,
                business_id TEXT NOT NULL,
                started_at TIMESTAMP,
                finished_at TIMESTAMP,
                status TEXT NOT NULL,
                sources_ok INTEGER DEFAULT 0,
                sources_failed INTEGER DEFAULT 0,
                error_detail TEXT,
                FOREIGN KEY (business_id) REFERENCES businesses(id)
            );

            CREATE TABLE IF NOT EXISTS candidate_changes (
                id TEXT PRIMARY KEY,
                run_id TEXT NOT NULL,
                competitor_id TEXT NOT NULL,
                source_id TEXT NOT NULL,
                signal_type TEXT NOT NULL,
                change_type TEXT NOT NULL,
                previous_text TEXT,
                current_text TEXT,
                diff_summary TEXT,
                detected_at TIMESTAMP,
                FOREIGN KEY (run_id) REFERENCES run_log(id),
                FOREIGN KEY (competitor_id) REFERENCES competitors(id),
                FOREIGN KEY (source_id) REFERENCES competitor_sources(id)
            );

            -- Feature 3: Advisor & Digest
            CREATE TABLE IF NOT EXISTS digests (
                id TEXT PRIMARY KEY,
                business_id TEXT NOT NULL,
                run_id TEXT NOT NULL,
                content_md TEXT NOT NULL,
                created_at TIMESTAMP,
                delivered BOOLEAN DEFAULT FALSE,
                delivered_at TIMESTAMP,
                FOREIGN KEY (business_id) REFERENCES businesses(id),
                FOREIGN KEY (run_id) REFERENCES run_log(id)
            );

            CREATE TABLE IF NOT EXISTS digest_items (
                id TEXT PRIMARY KEY,
                digest_id TEXT NOT NULL,
                candidate_change_id TEXT,
                competitor_name TEXT NOT NULL,
                signal_type TEXT NOT NULL,
                headline TEXT NOT NULL,
                detail TEXT,
                significance TEXT NOT NULL,
                relevance_score REAL,
                materiality_score REAL,
                included BOOLEAN DEFAULT TRUE,
                FOREIGN KEY (digest_id) REFERENCES digests(id),
                FOREIGN KEY (candidate_change_id) REFERENCES candidate_changes(id)
            );

            CREATE TABLE IF NOT EXISTS change_history (
                id TEXT PRIMARY KEY,
                business_id TEXT NOT NULL,
                competitor_id TEXT NOT NULL,
                signal_type TEXT NOT NULL,
                change_summary TEXT NOT NULL,
                significance TEXT,
                detected_at TIMESTAMP,
                digest_id TEXT,
                FOREIGN KEY (business_id) REFERENCES businesses(id),
                FOREIGN KEY (competitor_id) REFERENCES competitors(id),
                FOREIGN KEY (digest_id) REFERENCES digests(id)
            );

            -- Feature 5: Feedback & Learning
            CREATE TABLE IF NOT EXISTS digest_feedback (
                id TEXT PRIMARY KEY,
                digest_item_id TEXT NOT NULL,
                business_id TEXT NOT NULL,
                action TEXT NOT NULL,
                reason TEXT,
                created_at TIMESTAMP,
                FOREIGN KEY (digest_item_id) REFERENCES digest_items(id),
                FOREIGN KEY (business_id) REFERENCES businesses(id)
            );

            CREATE TABLE IF NOT EXISTS feedback_patterns (
                id TEXT PRIMARY KEY,
                business_id TEXT NOT NULL,
                pattern_type TEXT NOT NULL,
                pattern_value TEXT NOT NULL,
                dismiss_count INTEGER DEFAULT 0,
                flag_count INTEGER DEFAULT 0,
                last_updated TIMESTAMP,
                FOREIGN KEY (business_id) REFERENCES businesses(id)
            );

        """)

        # Feature 6: add archived column to competitors if not present
        cursor = await db.execute("PRAGMA table_info(competitors)")
        columns = [row[1] for row in await cursor.fetchall()]
        if "archived" not in columns:
            await db.execute(
                "ALTER TABLE competitors ADD COLUMN archived BOOLEAN DEFAULT FALSE"
            )

        await db.commit()
    finally:
        await db.close()
