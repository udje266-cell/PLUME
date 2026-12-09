-- Credit unique de 1 000 000 Plumes au compte administrateur « hyde ».
UPDATE "User"
SET "plumes" = "plumes" + 1000000
WHERE upper("role"::text) = 'ADMINISTRATEUR' AND lower("username") LIKE 'hyde%';
