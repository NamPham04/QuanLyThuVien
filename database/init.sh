#!/bin/sh
set -eu
SQLCMD=/opt/mssql-tools18/bin/sqlcmd

echo "Waiting for SQL Server..."
until "$SQLCMD" -S db -U sa -P "$MSSQL_SA_PASSWORD" -C -b -Q "SELECT 1" >/dev/null 2>&1; do
  sleep 2
done

echo "Initializing library database..."
"$SQLCMD" -S db -U sa -P "$MSSQL_SA_PASSWORD" -C -b -i /database/library.sql
"$SQLCMD" -S db -U sa -P "$MSSQL_SA_PASSWORD" -C -b -i /database/002_merge_additions.sql
"$SQLCMD" -S db -U sa -P "$MSSQL_SA_PASSWORD" -C -b -i /database/003_borrow_requests.sql
"$SQLCMD" -S db -U sa -P "$MSSQL_SA_PASSWORD" -C -b -i /database/004.sql
echo "Database initialization complete."
