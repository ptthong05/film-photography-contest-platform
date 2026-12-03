package com.example.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "portfolios")
public class Portfolio extends BaseEntity {
    @Column(nullable = false, length = 128)
    private String participantId;

    @Column(nullable = false, length = 120)
    private String title;

    @Column(length = 2000)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    private com.example.backend.enums.PortfolioVisibility visibility;

    @ManyToMany
    @JoinTable(
            name = "portfolio_frames",
            joinColumns = @JoinColumn(name = "portfolio_id"),
            inverseJoinColumns = @JoinColumn(name = "frame_id"),
            uniqueConstraints =
                    @UniqueConstraint(
                            name = "uq_portfolio_frame",
                            columnNames = {"portfolio_id", "frame_id"}))
    private java.util.Set<Frame> frames = new java.util.HashSet<>();

    public String getParticipantId() {
        return participantId;
    }

    public void setParticipantId(String v) {
        participantId = v;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String v) {
        title = v;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String v) {
        description = v;
    }

    public com.example.backend.enums.PortfolioVisibility getVisibility() {
        return visibility;
    }

    public void setVisibility(com.example.backend.enums.PortfolioVisibility v) {
        visibility = v;
    }

    public java.util.Set<Frame> getFrames() {
        return frames;
    }

    public void setFrames(java.util.Set<Frame> v) {
        frames = v;
    }
}
