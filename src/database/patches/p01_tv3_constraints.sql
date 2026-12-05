-- Chạy bằng MySQL client trên schema đã chọn, sau khi sao lưu và dừng các thao tác ghi.
-- Không xóa bản ghi trùng; nếu dữ liệu vi phạm, script dừng trước khi thêm constraint.
DELIMITER $$
DROP PROCEDURE IF EXISTS tv3_p01_add_constraints$$
CREATE PROCEDURE tv3_p01_add_constraints()
BEGIN
    IF EXISTS (SELECT 1 FROM frames GROUP BY film_roll_id, frame_number HAVING COUNT(*) > 1)
       OR EXISTS (SELECT 1 FROM submissions WHERE frame_id IS NOT NULL GROUP BY frame_id HAVING COUNT(*) > 1) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'TV3: duplicate data; reconcile records before adding constraints';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM (
        SELECT non_unique, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
        FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'frames'
        GROUP BY index_name, non_unique
    ) indexes_found WHERE non_unique = 0 AND cols = 'film_roll_id,frame_number') THEN
        ALTER TABLE frames ADD CONSTRAINT uq_frame_number UNIQUE (film_roll_id, frame_number);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM (
        SELECT non_unique, GROUP_CONCAT(column_name ORDER BY seq_in_index) AS cols
        FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'submissions'
        GROUP BY index_name, non_unique
    ) indexes_found WHERE non_unique = 0 AND cols = 'frame_id') THEN
        ALTER TABLE submissions ADD CONSTRAINT uq_submission_frame UNIQUE (frame_id);
    END IF;
END$$
DELIMITER ;
CALL tv3_p01_add_constraints();
DROP PROCEDURE tv3_p01_add_constraints;
