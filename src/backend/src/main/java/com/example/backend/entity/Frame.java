package com.example.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(
        name = "frames",
        uniqueConstraints =
                @UniqueConstraint(
                        name = "uq_frame_number",
                        columnNames = {"film_roll_id", "frame_number"}))
public class Frame extends BaseEntity {
    // Chỉ lưu ID tài nguyên authenticated; API đọc scan không công khai URL cloud.
    @Column(length = 255)
    private String scanPublicId;

    public String getScanPublicId() {
        return scanPublicId;
    }

    public void setScanPublicId(String value) {
        scanPublicId = value;
    }

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "film_roll_id", nullable = false)
    private FilmRoll filmRoll;

    @Column(nullable = false)
    private int frameNumber;

    @Column(length = 1000)
    private String notes;

    public FilmRoll getFilmRoll() {
        return filmRoll;
    }

    public void setFilmRoll(FilmRoll value) {
        this.filmRoll = value;
    }

    public int getFrameNumber() {
        return frameNumber;
    }

    public void setFrameNumber(int value) {
        this.frameNumber = value;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String value) {
        this.notes = value;
    }
}
