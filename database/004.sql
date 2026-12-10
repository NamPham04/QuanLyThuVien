USE library_db;
GO

CREATE OR ALTER TRIGGER dbo.trg_users_auto_reader
ON dbo.users
AFTER INSERT
AS
BEGIN
  SET NOCOUNT ON;
  INSERT INTO dbo.readers (user_id, card_number, full_name, email, card_expiry_date)
  SELECT i.user_id,
         N'TV' + RIGHT(N'00000' + CAST(i.user_id AS NVARCHAR(10)), 5),
         i.full_name, i.email,
         DATEADD(YEAR, 1, CAST(GETDATE() AS DATE))
  FROM inserted i
  WHERE i.role_id = 3
    AND NOT EXISTS (SELECT 1 FROM dbo.readers r WHERE r.user_id = i.user_id);
END;
GO

INSERT INTO dbo.readers (user_id, card_number, full_name, email, card_expiry_date)
SELECT u.user_id,
       N'TV' + RIGHT(N'00000' + CAST(u.user_id AS NVARCHAR(10)), 5),
       u.full_name, u.email,
       DATEADD(YEAR, 1, CAST(GETDATE() AS DATE))
FROM dbo.users u
WHERE u.role_id = 3
  AND NOT EXISTS (SELECT 1 FROM dbo.readers r WHERE r.user_id = u.user_id);
GO

SELECT * FROM dbo.readers;