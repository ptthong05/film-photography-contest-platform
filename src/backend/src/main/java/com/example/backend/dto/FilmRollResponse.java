package com.example.backend.dto;

import com.example.backend.entity.FilmRoll;

import java.util.List;

public record FilmRollResponse(
        String id,
        String code,
        String name,
        String brand,
        int iso,
        String format,
        String cameraBody,
        int totalFrames,
        List<Integer> usedFrameNumbers,
        long version) {
    public static FilmRollResponse from(FilmRoll r, List<Integer> numbers) {
        String rawId = r.getId();
        String shortId = rawId != null && rawId.length() > 8 ? rawId.substring(0, 8) : String.valueOf(rawId);
        return new FilmRollResponse(
                rawId,
                "ROLL #" + shortId,
                r.getName(),
                r.getBrand(),
                r.getIso(),
                r.getFormat(),
                r.getCameraBody(),
                r.getTotalFrames(),
                numbers,
                r.getVersion());
    }
}
