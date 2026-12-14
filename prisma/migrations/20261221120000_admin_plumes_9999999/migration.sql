-- Le compte administrateur « hyde » est fixe a 9 999 999 Plumes.
-- Migration jouee une seule fois.
UPDATE "User"
SET "plumes" = 9999999
WHERE upper("role"::text) = 'ADMINISTRATEUR' AND lower("username") LIKE 'hyde%';
