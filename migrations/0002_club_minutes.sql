-- Persistent club appearances, independent of short-lived form caches.
CREATE TABLE IF NOT EXISTS club_minutes (
 team TEXT NOT NULL, player TEXT NOT NULL, week TEXT NOT NULL, day TEXT NOT NULL,
 name TEXT NOT NULL, club TEXT NOT NULL, opponent TEXT NOT NULL, competition TEXT NOT NULL,
 minutes INTEGER NOT NULL CHECK(minutes BETWEEN 0 AND 130), goals INTEGER, assists INTEGER,
 yellow INTEGER, red INTEGER, rating REAL, mid INTEGER, source TEXT NOT NULL, url TEXT NOT NULL,
 rank INTEGER NOT NULL, observed_at INTEGER NOT NULL,
 PRIMARY KEY(team,player,day)
);
CREATE INDEX IF NOT EXISTS club_minutes_week ON club_minutes(team,week);
CREATE TABLE IF NOT EXISTS club_week_roster (
 team TEXT NOT NULL, week TEXT NOT NULL, player TEXT NOT NULL, name TEXT NOT NULL,
 club TEXT NOT NULL, priority INTEGER NOT NULL DEFAULT 0, injuries TEXT NOT NULL DEFAULT '[]',
 checked_at INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(team,week,player)
);
