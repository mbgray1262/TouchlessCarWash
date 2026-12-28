-- Paid AI services were retired on 2026-12-28. This key was already disabled at
-- Anthropic; remove the stored copy so nothing is left to steal.
DELETE FROM vault.secrets WHERE name = 'ANTHROPIC_API_KEY';
