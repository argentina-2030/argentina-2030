ALTER TABLE chat_messages ADD COLUMN room TEXT NOT NULL DEFAULT 'ARG';
CREATE INDEX IF NOT EXISTS idx_chat_room_at ON chat_messages(room, at DESC);
