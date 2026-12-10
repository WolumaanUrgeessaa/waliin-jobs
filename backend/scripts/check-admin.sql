SELECT email, role, "isActive", CASE WHEN "passwordHash" IS NULL THEN 'NO_HASH' ELSE 'HAS_HASH' END AS pwd_status FROM "User" WHERE role IN ('ADMIN','EDITOR') ORDER BY "createdAt";
