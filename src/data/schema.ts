import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Migrationen in Reihenfolge; die Nummer steht in `PRAGMA user_version`. Nie ändern, nur anhängen.
 *
 * OParl-Objekte behalten ihre Adresse als Kennung (`id`) und ihr vollständiges JSON (`json`); daneben stehen nur
 * die Spalten, nach denen die App sortiert, filtert oder sucht.
 */
export const MIGRATIONEN: ((db: SQLiteDatabase) => Promise<void>)[] = [
  async (db) => {
    await db.execAsync(`
      CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);

      CREATE TABLE body (
        id TEXT PRIMARY KEY,
        server TEXT NOT NULL,
        name TEXT NOT NULL,
        display_name TEXT NOT NULL,
        slug TEXT,
        ags TEXT,
        links TEXT NOT NULL,
        web TEXT,
        followed INTEGER NOT NULL DEFAULT 0,
        followed_at TEXT,
        synced_at TEXT,
        sync_state TEXT,
        sync_error TEXT
      );
      CREATE INDEX body_followed ON body(followed);

      CREATE TABLE organization (
        id TEXT PRIMARY KEY,
        body TEXT NOT NULL,
        name TEXT NOT NULL,
        short_name TEXT,
        classification TEXT,
        start_date TEXT,
        end_date TEXT,
        modified TEXT,
        json TEXT NOT NULL
      );
      CREATE INDEX organization_body ON organization(body);

      CREATE TABLE meeting (
        id TEXT PRIMARY KEY,
        uuid TEXT NOT NULL,
        body TEXT NOT NULL,
        name TEXT,
        start TEXT,
        end TEXT,
        cancelled INTEGER NOT NULL DEFAULT 0,
        room TEXT,
        organizations TEXT NOT NULL DEFAULT '[]',
        modified TEXT,
        offline INTEGER NOT NULL DEFAULT 0,
        json TEXT NOT NULL
      );
      CREATE INDEX meeting_body_start ON meeting(body, start);
      CREATE INDEX meeting_uuid ON meeting(uuid);

      CREATE TABLE meeting_organization (
        meeting TEXT NOT NULL,
        organization TEXT NOT NULL,
        PRIMARY KEY (meeting, organization)
      );
      CREATE INDEX meeting_organization_org ON meeting_organization(organization);

      CREATE TABLE agenda_item (
        id TEXT PRIMARY KEY,
        uuid TEXT NOT NULL,
        meeting TEXT NOT NULL,
        number TEXT,
        ord INTEGER,
        name TEXT,
        public INTEGER NOT NULL DEFAULT 1,
        consultation TEXT,
        result TEXT,
        resolution_text TEXT,
        json TEXT NOT NULL
      );
      CREATE INDEX agenda_item_meeting ON agenda_item(meeting, ord);
      CREATE INDEX agenda_item_uuid ON agenda_item(uuid);
      CREATE INDEX agenda_item_consultation ON agenda_item(consultation);

      CREATE TABLE paper (
        id TEXT PRIMARY KEY,
        uuid TEXT NOT NULL,
        body TEXT NOT NULL,
        name TEXT,
        reference TEXT,
        date TEXT,
        paper_type TEXT,
        modified TEXT,
        json TEXT NOT NULL
      );
      CREATE INDEX paper_body_date ON paper(body, date);
      CREATE INDEX paper_uuid ON paper(uuid);

      CREATE TABLE consultation (
        id TEXT PRIMARY KEY,
        paper TEXT,
        agenda_item TEXT,
        meeting TEXT,
        role TEXT,
        authoritative INTEGER,
        json TEXT NOT NULL
      );
      CREATE INDEX consultation_paper ON consultation(paper);
      CREATE INDEX consultation_meeting ON consultation(meeting);

      CREATE TABLE file (
        id TEXT PRIMARY KEY,
        name TEXT,
        file_name TEXT,
        mime TEXT,
        size INTEGER,
        date TEXT,
        access_url TEXT,
        download_url TEXT,
        sha256 TEXT,
        page_count INTEGER,
        local_path TEXT,
        downloaded_at TEXT
      );

      CREATE TABLE file_link (
        file TEXT NOT NULL,
        owner TEXT NOT NULL,
        role TEXT NOT NULL,
        ord INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (file, owner)
      );
      CREATE INDEX file_link_owner ON file_link(owner);

      CREATE TABLE bookmark (
        ref TEXT PRIMARY KEY,
        art TEXT NOT NULL,
        titel TEXT NOT NULL,
        untertitel TEXT,
        body TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE note (
        ref TEXT PRIMARY KEY,
        art TEXT NOT NULL,
        text TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        sent_at TEXT
      );

      CREATE TABLE outbox (
        id TEXT PRIMARY KEY,
        art TEXT NOT NULL,
        idempotency_key TEXT NOT NULL,
        method TEXT NOT NULL,
        path TEXT NOT NULL,
        body TEXT,
        scope TEXT NOT NULL,
        ziel TEXT,
        created_at TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'offen',
        last_error TEXT
      );

      CREATE TABLE work_org (
        kurzname TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        json TEXT NOT NULL,
        synced_at TEXT
      );

      CREATE TABLE work_item (
        art TEXT NOT NULL,
        id TEXT NOT NULL,
        org TEXT NOT NULL,
        sortierung TEXT,
        json TEXT NOT NULL,
        PRIMARY KEY (art, id)
      );
      CREATE INDEX work_item_org ON work_item(org, art, sortierung);
    `);
  },
];
