-- MySQL 8: chọn schema, sao lưu và dừng writer trước khi chạy; không bịa flags cho lịch sử cũ.
SET @tv3_ai_ddl = IF(
 EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
         AND table_name='verification_events' AND column_name='ai_duplicate'),
 'SELECT 1', 'ALTER TABLE verification_events ADD COLUMN ai_duplicate bit NULL');
PREPARE tv3_ai_stmt FROM @tv3_ai_ddl;
EXECUTE tv3_ai_stmt;
DEALLOCATE PREPARE tv3_ai_stmt;
SET @tv3_ai_ddl = IF(
 EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
         AND table_name='verification_events' AND column_name='ai_generated'),
 'SELECT 1', 'ALTER TABLE verification_events ADD COLUMN ai_generated bit NULL');
PREPARE tv3_ai_stmt FROM @tv3_ai_ddl;
EXECUTE tv3_ai_stmt;
DEALLOCATE PREPARE tv3_ai_stmt;
