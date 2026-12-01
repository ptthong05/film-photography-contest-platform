package com.example.backend.dto;

import com.example.backend.enums.EvidenceState;
import com.example.backend.integration.AiVerificationReader;

public record VerificationContextResponse(
        EvidenceState evidenceState, AiVerificationReader.Snapshot ai) {}
