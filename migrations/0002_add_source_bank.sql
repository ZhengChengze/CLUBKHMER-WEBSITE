-- Add source_bank column so admins can see which bank (ABA, ACLEDA, Wing, Bakong, or custom) players transferred from
ALTER TABLE orders ADD COLUMN source_bank TEXT;
