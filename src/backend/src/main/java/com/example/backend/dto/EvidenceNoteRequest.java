package com.example.backend.dto;

import jakarta.validation.constraints.Size;

public record EvidenceNoteRequest(
        @Size(max = 1000, message = "Độ dài tối đa {max} ký tự") String note) {}
