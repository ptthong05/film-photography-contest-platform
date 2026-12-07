package com.example.backend.dto;

import com.example.backend.entity.Portfolio;
import com.example.backend.enums.PortfolioVisibility;

import java.util.List;

public record PortfolioResponse(
        String id,
        String title,
        String description,
        PortfolioVisibility visibility,
        List<Photo> frames) {
    public record Photo(String frameId, int frameNumber, String scanPath) {}

    public static PortfolioResponse from(Portfolio p) {
        return new PortfolioResponse(
                p.getId(),
                p.getTitle(),
                p.getDescription(),
                p.getVisibility(),
                p.getFrames().stream()
                        .sorted(
                                java.util.Comparator.comparing(
                                        com.example.backend.entity.Frame::getId))
                        .map(
                                f ->
                                        new Photo(
                                                f.getId(),
                                                f.getFrameNumber(),
                                                f.getScanPublicId() == null
                                                        ? null
                                                        : "/api/frames/" + f.getId() + "/scan"))
                        .toList());
    }
}
