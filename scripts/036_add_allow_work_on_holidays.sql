-- Add column to allow specific holidays to be worked
ALTER TABLE holidays
ADD COLUMN IF NOT EXISTS allow_work BOOLEAN DEFAULT false;

-- Add comment explaining the column
COMMENT ON COLUMN holidays.allow_work IS 'Si es true, permite fichar en este festivo sin eliminarlo';
