-- Retire only the active built-in bot. Preserve messages, room links, agent settings and credentials.
UPDATE users SET status = 1 WHERE id = 'atoll' AND role = 2 AND status = 0;
