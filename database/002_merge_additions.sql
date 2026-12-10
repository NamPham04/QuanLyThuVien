
USE library_db;
GO

IF OBJECT_ID(N'dbo.refresh_tokens', N'U') IS NULL
CREATE TABLE dbo.refresh_tokens (
    token_id   INT IDENTITY(1,1) CONSTRAINT pk_refresh_tokens PRIMARY KEY,
    user_id    INT          NOT NULL,
    token_hash CHAR(64)     NOT NULL,                
    expires_at DATETIME2(0) NOT NULL,
    revoked_at DATETIME2(0) NULL,
    created_at DATETIME2(0) NOT NULL CONSTRAINT df_rt_created DEFAULT SYSDATETIME(),
    CONSTRAINT uq_rt_hash UNIQUE (token_hash),
    CONSTRAINT fk_rt_user FOREIGN KEY (user_id) REFERENCES dbo.users (user_id) ON DELETE CASCADE
);
GO

IF OBJECT_ID(N'dbo.books_import_temp', N'U') IS NULL
CREATE TABLE dbo.books_import_temp (
    id               INT IDENTITY(1,1) CONSTRAINT pk_books_import_temp PRIMARY KEY,
    title            NVARCHAR(255)  NOT NULL,
    isbn             NVARCHAR(50)   NULL,
    author           NVARCHAR(255)  NULL,
    publisher        NVARCHAR(255)  NULL,
    publication_year INT            NULL,
    quantity         INT            NOT NULL CONSTRAINT df_bit_qty DEFAULT 0,
    price            DECIMAL(12,2)  NULL,
    description      NVARCHAR(MAX)  NULL,
    created_at       DATETIME2(0)   NOT NULL CONSTRAINT df_bit_created DEFAULT SYSDATETIME()
);
GO
