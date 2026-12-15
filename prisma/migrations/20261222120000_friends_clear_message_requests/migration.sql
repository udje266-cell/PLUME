-- Conversations 1-a-1 restees en demande alors que les deux personnes sont amies.
UPDATE "Conversation" c SET "requestStatus" = 'ACCEPTED'
WHERE c."requestStatus" IN ('PENDING', 'REJECTED')
  AND (SELECT count(*) FROM "_UserConversations" uc WHERE uc."A" = c.id) = 2
  AND EXISTS (
    SELECT 1 FROM "_UserConversations" u1
    JOIN "_UserConversations" u2 ON u2."A" = u1."A" AND u2."B" <> u1."B"
    JOIN "Friendship" f ON f.status = 'ACCEPTED'
      AND ((f."requesterId" = u1."B" AND f."receiverId" = u2."B") OR (f."requesterId" = u2."B" AND f."receiverId" = u1."B"))
    WHERE u1."A" = c.id
  );
