-- Add title column to ebs table if it does not exist
-- Run this in Supabase SQL Editor (Project -> SQL)

BEGIN;

-- Add as text, nullable
ALTER TABLE public.ebs
  ADD COLUMN IF NOT EXISTS title text;

COMMIT;

-- If you prefer NOT NULL with default empty string, uncomment below:
-- ALTER TABLE public.ebs ADD COLUMN IF NOT EXISTS title text DEFAULT '';
-- ALTER TABLE public.ebs ALTER COLUMN title SET NOT NULL;
