-- The workspace's logo, kept by the Workspace (scope "workspace" in src/migrations.ts).
-- R2 keeps the file at `logo_key`, and
-- beside it the two variants served of it, which the uploader's browser made, unless files of
-- its type aren't resized (src/files/pictures.ts).
ALTER TABLE accounts ADD COLUMN logo_key TEXT;
-- The variants' type, or null when there are none to serve and the logo is Atoll's stock icon.
ALTER TABLE accounts ADD COLUMN logo_variant TEXT;
