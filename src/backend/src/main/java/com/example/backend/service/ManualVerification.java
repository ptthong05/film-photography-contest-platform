package com.example.backend.service;

import com.example.backend.dto.*;
import com.example.backend.entity.*;
import com.example.backend.enums.*;
import com.example.backend.exception.Tv3Exception;
import com.example.backend.integration.*;
import com.example.backend.repository.VerificationEventRepository;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

import java.util.List;

@Service
@Profile("tv3")
@Transactional(propagation = Propagation.MANDATORY)
public class ManualVerification {
    private final VerificationEventRepository events;
    private final ObjectProvider<AiVerificationReader> ai;

    public ManualVerification(
            VerificationEventRepository events, ObjectProvider<AiVerificationReader> ai) {
        this.events = events;
        this.ai = ai;
    }

    /**
     * Kiểm tra bài id đã có lịch sử hay chưa để ngăn xóa mất hồ sơ xác minh.
     */
    public boolean hasHistory(String id) {
        return events.existsBySubmissionId(id);
    }

    /**
     * id là Submission cần đọc kết quả TV5. Thiếu provider, kết quả rỗng hoặc provider ném lỗi được biểu
     * diễn UNAVAILABLE với flags null.
     * Không coi null là kết luận ảnh hợp lệ và không tự thay đổi trạng thái bài.
     */
    public AiVerificationReader.Snapshot ai(String id) {
        try {
            var provider = ai.getIfAvailable();
            if (provider != null) {
                var result = provider.read(id);
                if (result != null && result.state() != null) return result;
            }
        } catch (RuntimeException ex) {
            org.slf4j.LoggerFactory.getLogger(getClass()).warn("AI không khả dụng cho bài {}", id);
        }
        return new AiVerificationReader.Snapshot(
                AiVerificationReader.State.UNAVAILABLE, null, null);
    }

    /**
     * s là bài đã được caller kiểm tra quyền và khóa. status/evidence là trạng thái đích; đọc trạng thái cũ
     * trước khi caller cập nhật.
     * Ghi actor, lý do, thời điểm, quyết định, AI và ID bằng chứng trong transaction hiện tại; MANDATORY
     * ngăn ghi lịch sử ngoài transaction nghiệp vụ.
     */
    public void record(
            Submission s,
            Actor actor,
            String action,
            String reason,
            SubmissionStatus status,
            EvidenceState evidence,
            String asset) {
        VerificationEvent e = new VerificationEvent();
        e.setSubmission(s);
        e.setActorId(actor.id());
        e.setActorRole(actor.role());
        e.setAction(action);
        e.setReason(reason == null || reason.isBlank() ? "Xác minh thủ công" : reason.trim());
        e.setFromStatus(s.getStatus());
        e.setToStatus(status);
        e.setFromEvidence(s.getEvidenceState());
        e.setToEvidence(evidence);
        // Đọc provider một lần để state và flags cùng thuộc một snapshot, không quyết định thay người duyệt.
        var snapshot = ai(s.getId());
        e.setAiState(snapshot.state().name());
        e.setAiDuplicate(snapshot.duplicate());
        e.setAiGenerated(snapshot.aiGenerated());
        e.setEvidencePublicId(asset);
        events.saveAndFlush(e);
    }

    /**
     * Trả sự kiện của bài id theo createdAt rồi id; caller phải kiểm tra quyền trước. DTO chỉ chứa đường
     * API bằng chứng có bảo vệ.
     */
    public List<VerificationEventResponse> history(String id) {
        return events.findBySubmissionIdOrderByCreatedAtAscIdAsc(id).stream()
                .map(VerificationEventResponse::from)
                .toList();
    }

    /**
     * Chỉ trả ID tài nguyên khi eventId thuộc submissionId và có bằng chứng; tránh dùng ID sự kiện bài khác
     * để đọc ảnh trái phép.
     */
    public String evidence(String submissionId, String eventId) {
        return events.findById(eventId)
                .filter(
                        e ->
                                e.getSubmission().getId().equals(submissionId)
                                        && e.getEvidencePublicId() != null)
                .map(VerificationEvent::getEvidencePublicId)
                .orElseThrow(() -> new Tv3Exception(404, "Không tìm thấy bằng chứng"));
    }
}
