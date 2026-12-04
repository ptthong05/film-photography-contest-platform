package com.example.backend.service;

import java.util.List;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.backend.dto.OrganizerStatsResponse;
import com.example.backend.entity.Contest;
import com.example.backend.enums.ContestStatus;
import com.example.backend.enums.SubmissionStatus;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.SubmissionRepository;

@Service
public class OrganizerStatsService {

    private final ContestRepository contestRepository;
    private final SubmissionRepository submissionRepository;

    public OrganizerStatsService(
            ContestRepository contestRepository,
            SubmissionRepository submissionRepository) {
        this.contestRepository = contestRepository;
        this.submissionRepository = submissionRepository;
    }

    @Transactional(readOnly = true)
    public OrganizerStatsResponse getStats(String organizerId) {
        List<Contest> contests = contestRepository.findByCreatedById(organizerId);
        if (contests.isEmpty()) {
            return new OrganizerStatsResponse(0, 0, 0, 0, 0, 0, 0, 0);
        }
        List<String> contestIds = contests.stream()
                .map(contest -> String.valueOf(contest.getId()))
                .toList();
        return new OrganizerStatsResponse(
                contests.size(),
                contestRepository.countByCreatedByIdAndStatus(organizerId, ContestStatus.UPCOMING),
                contestRepository.countByCreatedByIdAndStatus(organizerId, ContestStatus.ACTIVE),
                contestRepository.countByCreatedByIdAndStatus(organizerId, ContestStatus.ENDED),
                submissionRepository.countByContestIdIn(contestIds),
                submissionRepository.countByContestIdInAndStatus(contestIds, SubmissionStatus.PENDING),
                submissionRepository.countByContestIdInAndStatus(contestIds, SubmissionStatus.VERIFIED),
                submissionRepository.countByContestIdInAndStatus(contestIds, SubmissionStatus.REJECTED));
    }
}
