
IF DB_ID(N'library_db') IS NULL
    CREATE DATABASE library_db;
GO
USE library_db;
GO

/* =====================================================================
   PHẦN 1: TẠO BẢNG
   ===================================================================== */

-- 1. ROLES
CREATE TABLE dbo.roles (
    role_id     INT IDENTITY(1,1) CONSTRAINT pk_roles PRIMARY KEY,
    role_name   NVARCHAR(30)  NOT NULL,
    description NVARCHAR(255) NULL,
    CONSTRAINT uq_roles_name UNIQUE (role_name)
);

-- 2. USERS (tài khoản đăng nhập: admin, thủ thư...)
CREATE TABLE dbo.users (
    user_id       INT IDENTITY(1,1) CONSTRAINT pk_users PRIMARY KEY,
    role_id       INT           NOT NULL,
    username      NVARCHAR(50)  NOT NULL,
    email         NVARCHAR(100) NOT NULL,
    password_hash NVARCHAR(255) NOT NULL,            -- bcrypt hash (Người 3 xử lý)
    full_name     NVARCHAR(100) NOT NULL,
    is_active     BIT           NOT NULL CONSTRAINT df_users_active DEFAULT 1,
    created_at    DATETIME2(0)  NOT NULL CONSTRAINT df_users_created DEFAULT SYSDATETIME(),
    updated_at    DATETIME2(0)  NOT NULL CONSTRAINT df_users_updated DEFAULT SYSDATETIME(),
    CONSTRAINT uq_users_username UNIQUE (username),
    CONSTRAINT uq_users_email    UNIQUE (email),
    CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES dbo.roles (role_id)
);

-- 3. AUTHORS
CREATE TABLE dbo.authors (
    author_id  INT IDENTITY(1,1) CONSTRAINT pk_authors PRIMARY KEY,
    full_name  NVARCHAR(100) NOT NULL,
    bio        NVARCHAR(MAX) NULL,
    created_at DATETIME2(0)  NOT NULL CONSTRAINT df_authors_created DEFAULT SYSDATETIME()
);

-- 4. CATEGORIES
CREATE TABLE dbo.categories (
    category_id INT IDENTITY(1,1) CONSTRAINT pk_categories PRIMARY KEY,
    name        NVARCHAR(100) NOT NULL,
    description NVARCHAR(255) NULL,
    CONSTRAINT uq_categories_name UNIQUE (name)
);

-- 5. PUBLISHERS
CREATE TABLE dbo.publishers (
    publisher_id INT IDENTITY(1,1) CONSTRAINT pk_publishers PRIMARY KEY,
    name         NVARCHAR(150) NOT NULL,
    address      NVARCHAR(255) NULL,
    phone        NVARCHAR(20)  NULL,
    email        NVARCHAR(100) NULL,
    CONSTRAINT uq_publishers_name UNIQUE (name)
);

-- 6. BOOKS
CREATE TABLE dbo.books (
    book_id          INT IDENTITY(1,1) CONSTRAINT pk_books PRIMARY KEY,
    isbn             NVARCHAR(20)  NULL,
    title            NVARCHAR(255) NOT NULL,
    category_id      INT           NOT NULL,
    publisher_id     INT           NOT NULL,
    publish_year     SMALLINT      NULL,
    price            DECIMAL(12,2) NOT NULL CONSTRAINT df_books_price DEFAULT 0,
    total_copies     INT           NOT NULL CONSTRAINT df_books_total DEFAULT 1,
    available_copies INT           NOT NULL CONSTRAINT df_books_avail DEFAULT 1,
    cover_image      NVARCHAR(255) NULL,
    description      NVARCHAR(MAX) NULL,
    is_deleted       BIT           NOT NULL CONSTRAINT df_books_deleted DEFAULT 0,  -- xóa mềm
    created_at       DATETIME2(0)  NOT NULL CONSTRAINT df_books_created DEFAULT SYSDATETIME(),
    updated_at       DATETIME2(0)  NOT NULL CONSTRAINT df_books_updated DEFAULT SYSDATETIME(),
    CONSTRAINT ck_books_total     CHECK (total_copies >= 0),
    CONSTRAINT ck_books_available CHECK (available_copies >= 0 AND available_copies <= total_copies),
    CONSTRAINT ck_books_price     CHECK (price >= 0),
    CONSTRAINT ck_books_year      CHECK (publish_year IS NULL OR publish_year BETWEEN 1000 AND 2100),
    CONSTRAINT fk_books_category  FOREIGN KEY (category_id)  REFERENCES dbo.categories (category_id),
    CONSTRAINT fk_books_publisher FOREIGN KEY (publisher_id) REFERENCES dbo.publishers (publisher_id)
);
-- UNIQUE cho cột cho phép NULL: SQL Server chỉ cho 1 dòng NULL, nên dùng filtered index
CREATE UNIQUE INDEX uq_books_isbn ON dbo.books (isbn) WHERE isbn IS NOT NULL;

-- 7. BOOK_AUTHORS (N-N giữa books và authors)
CREATE TABLE dbo.book_authors (
    book_id   INT NOT NULL,
    author_id INT NOT NULL,
    CONSTRAINT pk_book_authors PRIMARY KEY (book_id, author_id),
    CONSTRAINT fk_ba_book   FOREIGN KEY (book_id)   REFERENCES dbo.books (book_id) ON DELETE CASCADE,
    CONSTRAINT fk_ba_author FOREIGN KEY (author_id) REFERENCES dbo.authors (author_id)
);

-- 8. READERS
CREATE TABLE dbo.readers (
    reader_id        INT IDENTITY(1,1) CONSTRAINT pk_readers PRIMARY KEY,
    user_id          INT           NULL,            -- nếu độc giả có tài khoản đăng nhập
    card_number      NVARCHAR(20)  NOT NULL,
    full_name        NVARCHAR(100) NOT NULL,
    date_of_birth    DATE          NULL,
    email            NVARCHAR(100) NULL,
    phone            NVARCHAR(20)  NULL,
    address          NVARCHAR(255) NULL,
    card_issued_date DATE          NOT NULL CONSTRAINT df_readers_issued DEFAULT (CAST(GETDATE() AS DATE)),
    card_expiry_date DATE          NOT NULL,
    status           VARCHAR(20)   NOT NULL CONSTRAINT df_readers_status DEFAULT 'active',
    created_at       DATETIME2(0)  NOT NULL CONSTRAINT df_readers_created DEFAULT SYSDATETIME(),
    updated_at       DATETIME2(0)  NOT NULL CONSTRAINT df_readers_updated DEFAULT SYSDATETIME(),
    CONSTRAINT uq_readers_card UNIQUE (card_number),
    CONSTRAINT ck_readers_status CHECK (status IN ('active','suspended','expired')),
    CONSTRAINT ck_readers_expiry CHECK (card_expiry_date > card_issued_date),
    CONSTRAINT ck_readers_phone  CHECK (phone IS NULL OR
        (phone NOT LIKE '%[^0-9+ ]%' AND LEN(phone) BETWEEN 9 AND 15)),
    CONSTRAINT fk_readers_user FOREIGN KEY (user_id) REFERENCES dbo.users (user_id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX uq_readers_user ON dbo.readers (user_id) WHERE user_id IS NOT NULL;

-- 9. BORROW_SLIPS (phiếu mượn)
CREATE TABLE dbo.borrow_slips (
    slip_id     INT IDENTITY(1,1) CONSTRAINT pk_borrow_slips PRIMARY KEY,
    reader_id   INT           NOT NULL,
    staff_id    INT           NOT NULL,             -- thủ thư lập phiếu (users)
    borrow_date DATE          NOT NULL CONSTRAINT df_slips_borrow DEFAULT (CAST(GETDATE() AS DATE)),
    due_date    DATE          NOT NULL,
    renew_count TINYINT       NOT NULL CONSTRAINT df_slips_renew DEFAULT 0,
    status      VARCHAR(20)   NOT NULL CONSTRAINT df_slips_status DEFAULT 'borrowing',
    note        NVARCHAR(255) NULL,
    created_at  DATETIME2(0)  NOT NULL CONSTRAINT df_slips_created DEFAULT SYSDATETIME(),
    CONSTRAINT ck_slips_due    CHECK (due_date >= borrow_date),
    CONSTRAINT ck_slips_renew  CHECK (renew_count <= 2),
    CONSTRAINT ck_slips_status CHECK (status IN ('borrowing','returned')),
    CONSTRAINT fk_slips_reader FOREIGN KEY (reader_id) REFERENCES dbo.readers (reader_id),
    CONSTRAINT fk_slips_staff  FOREIGN KEY (staff_id)  REFERENCES dbo.users (user_id)
);

-- 10. BORROW_DETAILS (mỗi dòng = 1 cuốn sách trong phiếu)
CREATE TABLE dbo.borrow_details (
    detail_id      INT IDENTITY(1,1) CONSTRAINT pk_borrow_details PRIMARY KEY,
    slip_id        INT         NOT NULL,
    book_id        INT         NOT NULL,
    returned_date  DATE        NULL,                 -- NULL = chưa trả
    book_condition VARCHAR(10) NULL,                 -- tình trạng khi trả
    CONSTRAINT uq_details_slip_book UNIQUE (slip_id, book_id),
    CONSTRAINT ck_details_condition CHECK (book_condition IS NULL OR book_condition IN ('good','damaged','lost')),
    CONSTRAINT ck_details_return CHECK (
        (returned_date IS NULL AND book_condition IS NULL) OR
        (returned_date IS NOT NULL AND book_condition IS NOT NULL)),
    CONSTRAINT fk_details_slip FOREIGN KEY (slip_id) REFERENCES dbo.borrow_slips (slip_id),
    CONSTRAINT fk_details_book FOREIGN KEY (book_id) REFERENCES dbo.books (book_id)
);

-- 11. FINES (phạt)
CREATE TABLE dbo.fines (
    fine_id      INT IDENTITY(1,1) CONSTRAINT pk_fines PRIMARY KEY,
    reader_id    INT           NOT NULL,
    detail_id    INT           NOT NULL,
    reason       VARCHAR(10)   NOT NULL,
    overdue_days INT           NOT NULL CONSTRAINT df_fines_days DEFAULT 0,
    amount       DECIMAL(12,2) NOT NULL,
    status       VARCHAR(10)   NOT NULL CONSTRAINT df_fines_status DEFAULT 'unpaid',
    created_at   DATETIME2(0)  NOT NULL CONSTRAINT df_fines_created DEFAULT SYSDATETIME(),
    paid_at      DATETIME2(0)  NULL,
    CONSTRAINT uq_fines_detail_reason UNIQUE (detail_id, reason),
    CONSTRAINT ck_fines_reason CHECK (reason IN ('overdue','damaged','lost')),
    CONSTRAINT ck_fines_status CHECK (status IN ('unpaid','paid','waived')),
    CONSTRAINT ck_fines_amount CHECK (amount >= 0),
    CONSTRAINT ck_fines_days   CHECK (overdue_days >= 0),
    CONSTRAINT ck_fines_paid_at CHECK (
        (status = 'paid' AND paid_at IS NOT NULL) OR (status <> 'paid' AND paid_at IS NULL)),
    CONSTRAINT fk_fines_reader FOREIGN KEY (reader_id) REFERENCES dbo.readers (reader_id),
    CONSTRAINT fk_fines_detail FOREIGN KEY (detail_id) REFERENCES dbo.borrow_details (detail_id)
);
GO

/* =====================================================================
   PHẦN 2: INDEX
   (SQL Server KHÔNG tự tạo index cho khóa ngoại, nên phải tạo thủ công)
   ===================================================================== */
CREATE INDEX idx_users_role           ON dbo.users (role_id);
CREATE INDEX idx_books_title          ON dbo.books (title);                    -- tìm theo tiền tố tên sách
CREATE INDEX idx_books_category       ON dbo.books (category_id);
CREATE INDEX idx_books_publisher      ON dbo.books (publisher_id);
CREATE INDEX idx_books_stock          ON dbo.books (is_deleted, available_copies);  -- báo cáo tồn kho thấp
CREATE INDEX idx_book_authors_author  ON dbo.book_authors (author_id);
CREATE INDEX idx_readers_name         ON dbo.readers (full_name);
CREATE INDEX idx_slips_reader_status  ON dbo.borrow_slips (reader_id, status);
CREATE INDEX idx_slips_staff          ON dbo.borrow_slips (staff_id);
CREATE INDEX idx_slips_status_due     ON dbo.borrow_slips (status, due_date);  -- danh sách quá hạn
CREATE INDEX idx_details_book_returned ON dbo.borrow_details (book_id, returned_date);
CREATE INDEX idx_fines_reader_status  ON dbo.fines (reader_id, status);
GO

/* =====================================================================
   PHẦN 3: TRIGGER
   SQL Server trigger chạy theo CẢ LOẠT dòng (bảng inserted/deleted),
   nên viết theo kiểu tập hợp, không dùng NEW/OLD như MySQL.
   Khi vi phạm: ROLLBACK rồi THROW để báo lỗi cho ứng dụng.
   ===================================================================== */

-- Chặn lập phiếu khi thẻ không hợp lệ hoặc độc giả còn nợ phạt
CREATE TRIGGER dbo.trg_slips_ai ON dbo.borrow_slips
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (SELECT 1 FROM inserted i
               JOIN dbo.readers r ON r.reader_id = i.reader_id
               WHERE r.status <> 'active' OR r.card_expiry_date < CAST(GETDATE() AS DATE))
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50001, N'Thẻ độc giả bị khóa hoặc đã hết hạn', 1;
    END;

    IF EXISTS (SELECT 1 FROM inserted i
               JOIN dbo.fines f ON f.reader_id = i.reader_id AND f.status = 'unpaid')
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50002, N'Độc giả đang nợ tiền phạt, không thể mượn', 1;
    END;
END;
GO

-- Mượn sách: kiểm tra tồn kho, tối đa 5 cuốn/phiếu, rồi trừ tồn kho
CREATE TRIGGER dbo.trg_details_ai ON dbo.borrow_details
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    IF EXISTS (SELECT d.slip_id FROM dbo.borrow_details d
               WHERE d.slip_id IN (SELECT slip_id FROM inserted)
               GROUP BY d.slip_id HAVING COUNT(*) > 5)
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50003, N'Mỗi phiếu mượn tối đa 5 cuốn', 1;
    END;

    -- UPDLOCK + HOLDLOCK: khóa dòng sách, 2 người mượn cùng lúc không thể cùng lấy cuốn cuối
    IF EXISTS (SELECT 1
               FROM (SELECT book_id, COUNT(*) AS cnt FROM inserted GROUP BY book_id) x
               JOIN dbo.books b WITH (UPDLOCK, HOLDLOCK) ON b.book_id = x.book_id
               WHERE b.is_deleted = 1 OR b.available_copies < x.cnt)
    BEGIN
        ROLLBACK TRANSACTION;
        THROW 50004, N'Sách đã hết hoặc không còn phục vụ', 1;
    END;

    UPDATE b
       SET b.available_copies = b.available_copies - x.cnt
      FROM dbo.books b
      JOIN (SELECT book_id, COUNT(*) AS cnt FROM inserted GROUP BY book_id) x
        ON x.book_id = b.book_id;
END;
GO

-- Trả sách: cộng tồn kho (nếu mất sách thì giảm tổng số bản)
CREATE TRIGGER dbo.trg_details_au ON dbo.borrow_details
AFTER UPDATE
AS
BEGIN
    SET NOCOUNT ON;
    IF NOT UPDATE(returned_date) RETURN;

    UPDATE b
       SET b.available_copies = b.available_copies + x.cnt
      FROM dbo.books b
      JOIN (SELECT i.book_id, COUNT(*) AS cnt
              FROM inserted i JOIN deleted d ON d.detail_id = i.detail_id
             WHERE d.returned_date IS NULL AND i.returned_date IS NOT NULL
               AND i.book_condition IN ('good','damaged')
             GROUP BY i.book_id) x ON x.book_id = b.book_id;

    UPDATE b
       SET b.total_copies = b.total_copies - x.cnt
      FROM dbo.books b
      JOIN (SELECT i.book_id, COUNT(*) AS cnt
              FROM inserted i JOIN deleted d ON d.detail_id = i.detail_id
             WHERE d.returned_date IS NULL AND i.returned_date IS NOT NULL
               AND i.book_condition = 'lost'
             GROUP BY i.book_id) x ON x.book_id = b.book_id;
END;
GO

/* =====================================================================
   PHẦN 4: STORED PROCEDURE
   ===================================================================== */

-- MƯỢN SÁCH: tạo phiếu + nhiều cuốn trong 1 transaction
-- Gọi: DECLARE @slip INT;
--      EXEC dbo.sp_borrow_books @reader_id=1, @staff_id=1, @days=14, @book_ids=N'[3,5,8]', @slip_id=@slip OUTPUT;
CREATE PROCEDURE dbo.sp_borrow_books
    @reader_id INT,
    @staff_id  INT,
    @days      INT,
    @book_ids  NVARCHAR(MAX),      -- mảng JSON các book_id, ví dụ N'[3,5,8]'
    @slip_id   INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRY
        IF @days IS NULL OR @days < 1 OR @days > 30
            THROW 50010, N'Số ngày mượn phải từ 1 đến 30', 1;
        IF @book_ids IS NULL OR ISJSON(@book_ids) = 0 OR NOT EXISTS (SELECT 1 FROM OPENJSON(@book_ids))
            THROW 50011, N'Phải chọn ít nhất 1 cuốn sách (mảng JSON)', 1;

        BEGIN TRANSACTION;

        INSERT INTO dbo.borrow_slips (reader_id, staff_id, borrow_date, due_date)
        VALUES (@reader_id, @staff_id, CAST(GETDATE() AS DATE),
                DATEADD(DAY, @days, CAST(GETDATE() AS DATE)));
        SET @slip_id = SCOPE_IDENTITY();

        INSERT INTO dbo.borrow_details (slip_id, book_id)
        SELECT @slip_id, CAST([value] AS INT)
          FROM OPENJSON(@book_ids);

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- TRẢ SÁCH: cập nhật dòng chi tiết, tính phạt, đóng phiếu nếu trả hết
-- Gọi: EXEC dbo.sp_return_book @detail_id=1, @condition='good';   -- good | damaged | lost
-- Quy tắc phạt (có thể chỉnh): quá hạn 5.000đ/ngày/cuốn; hỏng = 50% giá; mất = 100% giá
CREATE PROCEDURE dbo.sp_return_book
    @detail_id INT,
    @condition VARCHAR(10)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @slip INT, @reader INT, @due DATE, @returned DATE,
            @price DECIMAL(12,2), @days INT, @open INT,
            @rate DECIMAL(12,2) = 5000;

    BEGIN TRY
        IF @condition IS NULL OR @condition NOT IN ('good','damaged','lost')
            THROW 50020, N'Tình trạng sách phải là good, damaged hoặc lost', 1;

        BEGIN TRANSACTION;

        SELECT @slip = d.slip_id, @returned = d.returned_date,
               @reader = s.reader_id, @due = s.due_date, @price = b.price
          FROM dbo.borrow_details d WITH (UPDLOCK)
          JOIN dbo.borrow_slips s ON s.slip_id = d.slip_id
          JOIN dbo.books b        ON b.book_id = d.book_id
         WHERE d.detail_id = @detail_id;

        IF @slip IS NULL
            THROW 50021, N'Không tìm thấy dòng mượn sách', 1;
        IF @returned IS NOT NULL
            THROW 50022, N'Cuốn sách này đã được trả rồi', 1;

        -- trigger trg_details_au sẽ tự cộng tồn kho
        UPDATE dbo.borrow_details
           SET returned_date = CAST(GETDATE() AS DATE), book_condition = @condition
         WHERE detail_id = @detail_id;

        SET @days = DATEDIFF(DAY, @due, CAST(GETDATE() AS DATE));
        IF @days > 0
            INSERT INTO dbo.fines (reader_id, detail_id, reason, overdue_days, amount)
            VALUES (@reader, @detail_id, 'overdue', @days, @days * @rate);

        IF @condition = 'lost'
            INSERT INTO dbo.fines (reader_id, detail_id, reason, amount)
            VALUES (@reader, @detail_id, 'lost', @price);
        ELSE IF @condition = 'damaged'
            INSERT INTO dbo.fines (reader_id, detail_id, reason, amount)
            VALUES (@reader, @detail_id, 'damaged', @price * 0.5);

        SELECT @open = COUNT(*) FROM dbo.borrow_details
         WHERE slip_id = @slip AND returned_date IS NULL;
        IF @open = 0
            UPDATE dbo.borrow_slips SET status = 'returned' WHERE slip_id = @slip;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- GIA HẠN: tối đa 2 lần, mỗi lần 1-14 ngày, không gia hạn phiếu đã quá hạn
-- Gọi: EXEC dbo.sp_renew_slip @slip_id=1, @extra_days=7;
CREATE PROCEDURE dbo.sp_renew_slip
    @slip_id    INT,
    @extra_days INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    DECLARE @status VARCHAR(20), @due DATE, @renew TINYINT;

    BEGIN TRY
        IF @extra_days IS NULL OR @extra_days < 1 OR @extra_days > 14
            THROW 50030, N'Số ngày gia hạn phải từ 1 đến 14', 1;

        BEGIN TRANSACTION;

        SELECT @status = status, @due = due_date, @renew = renew_count
          FROM dbo.borrow_slips WITH (UPDLOCK)
         WHERE slip_id = @slip_id;

        IF @status IS NULL
            THROW 50031, N'Không tìm thấy phiếu mượn', 1;
        IF @status <> 'borrowing'
            THROW 50032, N'Phiếu đã trả hết, không thể gia hạn', 1;
        IF @due < CAST(GETDATE() AS DATE)
            THROW 50033, N'Phiếu đã quá hạn, không thể gia hạn', 1;
        IF @renew >= 2
            THROW 50034, N'Đã gia hạn tối đa 2 lần', 1;

        UPDATE dbo.borrow_slips
           SET due_date = DATEADD(DAY, @extra_days, due_date),
               renew_count = renew_count + 1
         WHERE slip_id = @slip_id;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO

-- THANH TOÁN PHẠT: Gọi: EXEC dbo.sp_pay_fine @fine_id=1;
CREATE PROCEDURE dbo.sp_pay_fine
    @fine_id INT
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE dbo.fines
       SET status = 'paid', paid_at = SYSDATETIME()
     WHERE fine_id = @fine_id AND status = 'unpaid';

    IF @@ROWCOUNT = 0
        THROW 50040, N'Khoản phạt không tồn tại hoặc đã được xử lý', 1;
END;
GO

/* =====================================================================
   PHẦN 5: VIEW báo cáo (Người 1 dùng cho /api/reports)
   ===================================================================== */
CREATE VIEW dbo.v_overdue_books AS
SELECT s.slip_id, r.reader_id, r.full_name AS reader_name, r.phone,
       b.book_id, b.title, s.due_date,
       DATEDIFF(DAY, s.due_date, CAST(GETDATE() AS DATE)) AS overdue_days
  FROM dbo.borrow_slips s
  JOIN dbo.borrow_details d ON d.slip_id = s.slip_id AND d.returned_date IS NULL
  JOIN dbo.readers r        ON r.reader_id = s.reader_id
  JOIN dbo.books b          ON b.book_id = d.book_id
 WHERE s.status = 'borrowing' AND s.due_date < CAST(GETDATE() AS DATE);
GO

/* =====================================================================
   PHẦN 6: DỮ LIỆU KHỞI TẠO TỐI THIỂU
   ===================================================================== */
INSERT INTO dbo.roles (role_name, description) VALUES
    (N'admin',     N'Quản trị hệ thống'),
    (N'librarian', N'Thủ thư: quản lý sách, mượn trả'),
    (N'reader',    N'Độc giả');
GO
