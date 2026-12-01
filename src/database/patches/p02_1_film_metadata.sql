-- MySQL 8: chọn schema, sao lưu đầy đủ, dừng ứng dụng và mọi writer trước khi chạy.
-- Chạy TRƯỚC phiên bản ứng dụng P02.1. Không dùng ddl-auto=update để chuyển dữ liệu cũ.
-- DDL MySQL không rollback toàn bộ; nếu lỗi phải dừng triển khai và đối soát bản sao lưu.
CREATE TABLE IF NOT EXISTS film_metadata (
 submission_id varchar(36) NOT NULL PRIMARY KEY,
 film_brand varchar(120), film_stock varchar(120), iso int,
 camera varchar(200), lens varchar(200), film_format varchar(40), frame_number varchar(10),
 shooting_date date, shooting_location varchar(300), developing_lab varchar(200), scan_spec varchar(500),
 CONSTRAINT fk_metadata_submission FOREIGN KEY (submission_id) REFERENCES submissions(id)
);
DELIMITER $$
DROP PROCEDURE IF EXISTS tv3_p02_metadata$$
CREATE PROCEDURE tv3_p02_metadata()
BEGIN
 IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
            AND table_name='submissions' AND column_name='film_brand') THEN
  INSERT INTO film_metadata
  SELECT id,film_brand,film_stock,iso,camera,lens,film_format,frame_number,shooting_date,
         shooting_location,developing_lab,scan_spec FROM submissions s
  WHERE NOT EXISTS (SELECT 1 FROM film_metadata m WHERE m.submission_id=s.id);
  IF EXISTS (SELECT 1 FROM submissions s LEFT JOIN film_metadata m ON m.submission_id=s.id
    WHERE m.submission_id IS NULL OR NOT (
      s.film_brand <=> m.film_brand AND s.film_stock <=> m.film_stock AND s.iso <=> m.iso
      AND s.camera <=> m.camera AND s.lens <=> m.lens AND s.film_format <=> m.film_format
      AND s.frame_number <=> m.frame_number AND s.shooting_date <=> m.shooting_date
      AND s.shooting_location <=> m.shooting_location AND s.developing_lab <=> m.developing_lab
      AND s.scan_spec <=> m.scan_spec)) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Metadata mismatch: stop deployment and reconcile backup';
  END IF;
  -- Chỉ bỏ cột nguồn sau khi toàn bộ giá trị đã được đối chiếu NULL-safe.
  ALTER TABLE submissions DROP COLUMN film_brand, DROP COLUMN film_stock, DROP COLUMN iso,
    DROP COLUMN camera, DROP COLUMN lens, DROP COLUMN film_format, DROP COLUMN frame_number,
    DROP COLUMN shooting_date, DROP COLUMN shooting_location, DROP COLUMN developing_lab, DROP COLUMN scan_spec;
 END IF;
END$$
DELIMITER ;
CALL tv3_p02_metadata();
DROP PROCEDURE tv3_p02_metadata;
