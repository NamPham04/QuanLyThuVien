
USE library_db;
GO

IF OBJECT_ID(N'dbo.borrow_requests', N'U') IS NOT NULL
   AND COL_LENGTH(N'dbo.borrow_requests', N'days') IS NULL
BEGIN
    IF EXISTS (SELECT 1 FROM dbo.borrow_requests)
        THROW 50001, N'Bảng borrow_requests cũ đang có dữ liệu, không tự xóa. Hãy sao lưu rồi xử lý thủ công.', 1;
    IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE referenced_object_id = OBJECT_ID(N'dbo.borrow_requests'))
        THROW 50002, N'Có bảng khác tham chiếu borrow_requests cũ, không tự xóa.', 1;
    DROP TABLE dbo.borrow_requests;
END
GO

IF OBJECT_ID(N'dbo.borrow_requests', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.borrow_requests (
        request_id    INT IDENTITY(1,1) CONSTRAINT pk_borrow_requests PRIMARY KEY,
        reader_id     INT           NOT NULL,
        book_id       INT           NOT NULL,
        days          INT           NOT NULL,
        status        VARCHAR(20)   NOT NULL CONSTRAINT df_borrow_requests_status DEFAULT 'pending',
        reject_reason NVARCHAR(255) NULL,
        slip_id       INT           NULL,
        handled_by    INT           NULL,
        handled_at    DATETIME2(0)  NULL,
        created_at    DATETIME2(0)  NOT NULL CONSTRAINT df_borrow_requests_created DEFAULT SYSDATETIME(),
        CONSTRAINT ck_borrow_requests_days   CHECK (days BETWEEN 1 AND 30),
        CONSTRAINT ck_borrow_requests_status CHECK (status IN ('pending','approved','rejected','cancelled')),
        CONSTRAINT fk_borrow_requests_reader FOREIGN KEY (reader_id)  REFERENCES dbo.readers (reader_id),
        CONSTRAINT fk_borrow_requests_book   FOREIGN KEY (book_id)    REFERENCES dbo.books (book_id),
        CONSTRAINT fk_borrow_requests_slip   FOREIGN KEY (slip_id)    REFERENCES dbo.borrow_slips (slip_id),
        CONSTRAINT fk_borrow_requests_staff  FOREIGN KEY (handled_by) REFERENCES dbo.users (user_id)
    );
    -- Mỗi độc giả chỉ có 1 yêu cầu đang chờ cho mỗi cuốn
    CREATE UNIQUE INDEX uq_borrow_requests_pending ON dbo.borrow_requests (reader_id, book_id) WHERE status = 'pending';
    CREATE INDEX ix_borrow_requests_status ON dbo.borrow_requests (status, created_at);
END
GO