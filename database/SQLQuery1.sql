USE library_db;
GO

CREATE TABLE dbo.borrow_requests (
    request_id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NOT NULL,
    book_id INT NOT NULL,
    request_date DATETIME2 DEFAULT SYSDATETIME(),
    status VARCHAR(20) DEFAULT 'pending',
    note NVARCHAR(255),

    CONSTRAINT FK_request_user
        FOREIGN KEY (user_id) REFERENCES dbo.users(user_id),

    CONSTRAINT FK_request_book
        FOREIGN KEY (book_id) REFERENCES dbo.books(book_id),

    CONSTRAINT CK_request_status
        CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled'))
);
GO