-- MySQL 8: sao lưu, chọn đúng schema và dừng writer trước khi chạy trên môi trường tích hợp.
-- Chỉ bổ sung cột; không upload, xóa hoặc di trú ảnh cloud cũ.
SET @tv3_contact_ddl = IF(
  EXISTS (SELECT 1 FROM information_schema.columns
          WHERE table_schema=DATABASE() AND table_name='submissions' AND column_name='contact_sheet_public_id'),
  'SELECT 1',
  'ALTER TABLE submissions ADD COLUMN contact_sheet_public_id varchar(255) NULL'
);
PREPARE tv3_contact_stmt FROM @tv3_contact_ddl;
EXECUTE tv3_contact_stmt;
DEALLOCATE PREPARE tv3_contact_stmt;
