-- Le compte administrateur « hyde » est remis a 3 000 000 Plumes.
-- Migration jouee une seule fois.
UPDATE "User"
SET "plumes" = 3000000
WHERE upper("role"::text) = 'ADMINISTRATEUR' AND lower("username") LIKE 'hyde%';
