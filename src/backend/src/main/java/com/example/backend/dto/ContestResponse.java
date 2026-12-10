package com.example.backend.dto;

import java.time.LocalDateTime;

import com.example.backend.enums.ContestStatus;

public class ContestResponse {

    private Long id;
    private String title;
    private String description;
    private String bannerUrl;
    private String organizer;
    private Long categoryId;
    private String categoryName;
    private LocalDateTime startDate;
    private LocalDateTime endDate;
    private LocalDateTime registrationDeadline;
    private LocalDateTime judgingEndDate;
    private LocalDateTime resultsDate;
    private String rules;
    private String tags;
    private String criteriaJson;
    private Integer maxPhotosPerPerson;
    private String prizesJson;
    private String judgeIdsJson;
    private ContestStatus status;
    private String createdById;
    private LocalDateTime createdAt;
    private int participantCount;
    private int submissionCount;

    public ContestResponse() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getBannerUrl() {
        return bannerUrl;
    }

    public void setBannerUrl(String bannerUrl) {
        this.bannerUrl = bannerUrl;
    }

    public String getOrganizer() {
        return organizer;
    }

    public void setOrganizer(String organizer) {
        this.organizer = organizer;
    }

    public Long getCategoryId() {
        return categoryId;
    }

    public void setCategoryId(Long categoryId) {
        this.categoryId = categoryId;
    }

    public String getCategoryName() {
        return categoryName;
    }

    public void setCategoryName(String categoryName) {
        this.categoryName = categoryName;
    }

    public LocalDateTime getStartDate() {
        return startDate;
    }

    public void setStartDate(LocalDateTime startDate) {
        this.startDate = startDate;
    }

    public LocalDateTime getEndDate() {
        return endDate;
    }

    public void setEndDate(LocalDateTime endDate) {
        this.endDate = endDate;
    }

    public LocalDateTime getRegistrationDeadline() {
        return registrationDeadline;
    }

    public void setRegistrationDeadline(LocalDateTime registrationDeadline) {
        this.registrationDeadline = registrationDeadline;
    }

    public ContestStatus getStatus() {
        return status;
    }

    public void setStatus(ContestStatus status) {
        this.status = status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getJudgingEndDate() {
        return judgingEndDate;
    }

    public void setJudgingEndDate(LocalDateTime judgingEndDate) {
        this.judgingEndDate = judgingEndDate;
    }

    public LocalDateTime getResultsDate() {
        return resultsDate;
    }

    public void setResultsDate(LocalDateTime resultsDate) {
        this.resultsDate = resultsDate;
    }

    public String getRules() {
        return rules;
    }

    public void setRules(String rules) {
        this.rules = rules;
    }

    public String getTags() {
        return tags;
    }

    public void setTags(String tags) {
        this.tags = tags;
    }

    public String getCriteriaJson() {
        return criteriaJson;
    }

    public void setCriteriaJson(String criteriaJson) {
        this.criteriaJson = criteriaJson;
    }

    public Integer getMaxPhotosPerPerson() {
        return maxPhotosPerPerson;
    }

    public void setMaxPhotosPerPerson(Integer maxPhotosPerPerson) {
        this.maxPhotosPerPerson = maxPhotosPerPerson;
    }

    public String getPrizesJson() {
        return prizesJson;
    }

    public void setPrizesJson(String prizesJson) {
        this.prizesJson = prizesJson;
    }

    public String getJudgeIdsJson() {
        return judgeIdsJson;
    }

    public void setJudgeIdsJson(String judgeIdsJson) {
        this.judgeIdsJson = judgeIdsJson;
    }

    public String getCreatedById() {
        return createdById;
    }

    public void setCreatedById(String createdById) {
        this.createdById = createdById;
    }

    public int getParticipantCount() {
        return participantCount;
    }

    public void setParticipantCount(int participantCount) {
        this.participantCount = participantCount;
    }

    public int getSubmissionCount() {
        return submissionCount;
    }

    public void setSubmissionCount(int submissionCount) {
        this.submissionCount = submissionCount;
    }
}