package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.backend.dto.CriteriaTemplateRequest;
import com.example.backend.dto.JudgingCriteriaRequest;
import com.example.backend.dto.JudgingCriterionRequest;
import com.example.backend.dto.JudgingCriterionResponse;
import com.example.backend.entity.Contest;
import com.example.backend.entity.CriteriaTemplate;
import com.example.backend.entity.Evaluation;
import com.example.backend.entity.JudgeAssignment;
import com.example.backend.entity.embedded.TemplateCriterion;
import com.example.backend.enums.NotificationType;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ConflictException;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.CriteriaTemplateRepository;
import com.example.backend.repository.EvaluationRepository;
import com.example.backend.repository.JudgeAssignmentRepository;
import com.example.backend.repository.JudgingCriterionRepository;
import com.example.backend.service.CriteriaTemplateService;
import com.example.backend.service.JudgingCriterionService;
import com.example.backend.service.NotificationService;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

/** Minh chứng task: CSDL + API tiêu chí chấm, Validation điểm (tổng trọng số, bộ tiêu chí mẫu, bộ mặc định ảnh phim) */
class CriteriaAndTemplateTest {

    static JudgingCriterionRequest item(String name, double weight) {
        return new JudgingCriterionRequest(name, null, 10, weight);
    }

    @Nested
    @ExtendWith(MockitoExtension.class)
    class ContestCriteria {
        @Mock JudgingCriterionRepository criteria;
        @Mock ContestRepository contests;
        @Mock EvaluationRepository evaluations;
        @Mock JudgeAssignmentRepository assignments;
        @Mock NotificationService notifications;
        JudgingCriterionService service;

        @BeforeEach
        void init() {
            service = new JudgingCriterionService(criteria, contests, evaluations, assignments, notifications);
            lenient().when(contests.existsById(1L)).thenReturn(true);
        }

        @Test
        void weightsMustSumToOneHundred() {
            assertThatThrownBy(() -> service.replace(1L, new JudgingCriteriaRequest(List.of(item("Bố cục", 50), item("Màu", 40)))))
                    .isInstanceOf(BadRequestException.class)
                    .hasMessageContaining("100%");
            verify(criteria, never()).deleteByContestId(any());
        }

        @Test
        void criterionNamesMustBeUnique() {
            assertThatThrownBy(() -> service.replace(1L, new JudgingCriteriaRequest(List.of(item("Bố cục", 50), item("bố cục ", 50)))))
                    .isInstanceOf(BadRequestException.class)
                    .hasMessageContaining("trùng tên");
        }

        @Test
        void criteriaAreLockedOnceScoringStarted() {
            when(evaluations.findByContestId(1L)).thenReturn(List.of(new Evaluation()));

            assertThatThrownBy(() -> service.replace(1L, new JudgingCriteriaRequest(List.of(item("Bố cục", 100)))))
                    .isInstanceOf(ConflictException.class);
        }

        @Test
        void replaceStoresOrderAndNotifiesAssignedJudgesOnce() {
            when(criteria.saveAll(anyIterable())).thenAnswer(call -> call.getArgument(0));
            Contest contest = new Contest();
            contest.setId(1L);
            contest.setTitle("Film 35mm");
            when(contests.findById(1L)).thenReturn(Optional.of(contest));
            when(assignments.findByContestId(1L)).thenReturn(List.of(assignment("judge-1"), assignment("judge-1"), assignment("judge-2")));

            List<JudgingCriterionResponse> saved = service.replace(1L,
                    new JudgingCriteriaRequest(List.of(item("Bố cục", 60), item("Kỹ thuật phim", 40))));

            assertThat(saved).extracting(JudgingCriterionResponse::name).containsExactly("Bố cục", "Kỹ thuật phim");
            verify(criteria).deleteByContestId(1L);
            verify(notifications).notify(eq("judge-1"), eq(NotificationType.CRITERIA_UPDATE), any());
            verify(notifications).notify(eq("judge-2"), eq(NotificationType.CRITERIA_UPDATE), any());
        }

        private JudgeAssignment assignment(String judgeId) {
            JudgeAssignment value = new JudgeAssignment();
            value.setContestId(1L);
            value.setRoundId(10L);
            value.setJudgeId(judgeId);
            return value;
        }
    }

    @Nested
    @ExtendWith(MockitoExtension.class)
    class Templates {
        @Mock CriteriaTemplateRepository templates;
        @Mock JudgingCriterionService criterionService;
        CriteriaTemplateService service;

        @BeforeEach
        void init() {
            service = new CriteriaTemplateService(templates, criterionService);
            lenient().when(templates.save(any(CriteriaTemplate.class))).thenAnswer(call -> call.getArgument(0));
        }

        @Test
        void defaultFilmTemplateIsCreatedOnceWithWeightsSummingTo100() {
            when(templates.findFirstByDefaultTemplateTrue()).thenReturn(Optional.empty());

            CriteriaTemplate created = service.ensureDefault();

            assertThat(created.isDefaultTemplate()).isTrue();
            assertThat(created.getName()).isEqualTo(CriteriaTemplateService.DEFAULT_NAME);
            assertThat(created.getCriteria()).extracting(TemplateCriterion::name)
                    .contains("Kỹ thuật phim", "Bố cục & Ánh sáng");
            assertThat(created.getCriteria().stream().mapToDouble(TemplateCriterion::weight).sum()).isEqualTo(100);
        }

        @Test
        void templateValidatesWeightsAndUniqueName() {
            assertThatThrownBy(() -> service.create(new CriteriaTemplateRequest("Mẫu A", null, List.of(item("Bố cục", 70)))))
                    .isInstanceOf(BadRequestException.class);
            when(templates.existsByNameIgnoreCase("Mẫu A")).thenReturn(true);
            assertThatThrownBy(() -> service.create(new CriteriaTemplateRequest("Mẫu A", null, List.of(item("Bố cục", 100)))))
                    .isInstanceOf(ConflictException.class);
        }

        @Test
        void defaultTemplateCannotBeDeleted() {
            CriteriaTemplate template = new CriteriaTemplate();
            template.setDefaultTemplate(true);
            when(templates.findById("t-1")).thenReturn(Optional.of(template));

            assertThatThrownBy(() -> service.delete("t-1")).isInstanceOf(ConflictException.class);
            verify(templates, never()).delete(any());
        }

        @Test
        void defaultCriteriaAppliedOnlyWhenContestHasNone() {
            CriteriaTemplate template = new CriteriaTemplate();
            template.setDefaultTemplate(true);
            template.setCriteria(List.of(new TemplateCriterion("Bố cục", null, 10, 100, 0)));
            when(templates.findFirstByDefaultTemplateTrue()).thenReturn(Optional.of(template));
            when(criterionService.getByContest(1L)).thenReturn(List.of());
            when(criterionService.getByContest(2L)).thenReturn(List.of(new JudgingCriterionResponse("c", "Có sẵn", null, 10, 100)));

            assertThat(service.applyDefaultIfMissing(1L)).isTrue();
            assertThat(service.applyDefaultIfMissing(2L)).isFalse();

            ArgumentCaptor<JudgingCriteriaRequest> applied = ArgumentCaptor.forClass(JudgingCriteriaRequest.class);
            verify(criterionService).replace(eq(1L), applied.capture());
            assertThat(applied.getValue().criteria()).extracting(JudgingCriterionRequest::name).containsExactly("Bố cục");
            verify(criterionService, never()).replace(eq(2L), any());
        }
    }
}
