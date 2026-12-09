package com.example.backend.service;

import com.example.backend.dto.CriteriaTemplateRequest;
import com.example.backend.dto.CriteriaTemplateResponse;
import com.example.backend.dto.JudgingCriteriaRequest;
import com.example.backend.dto.JudgingCriterionRequest;
import com.example.backend.dto.JudgingCriterionResponse;
import com.example.backend.entity.CriteriaTemplate;
import com.example.backend.entity.embedded.TemplateCriterion;
import com.example.backend.exception.ConflictException;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.CriteriaTemplateRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;

/**
 * Bộ tiêu chí chấm mẫu (task Validation điểm): quản trị viên tạo/sửa/xóa, ban tổ chức áp vào cuộc thi.
 * Bộ mặc định đặc thù ảnh phim luôn tồn tại (tạo lúc khởi động) và được áp tự động khi phân công một cuộc thi
 * chưa có tiêu chí, để giám khảo không bị chặn chấm vì thiếu tiêu chí.
 */
@Service
public class CriteriaTemplateService {

    public static final String DEFAULT_NAME = "Mặc định ảnh phim";
    private static final String DEFAULT_DESCRIPTION =
            "Bộ tiêu chí đặc thù nhiếp ảnh phim: bố cục, cảm xúc, kỹ thuật phim (phơi sáng, hạt grain, màu) và tính độc bản.";
    /** name, mô tả, điểm tối đa, trọng số % */
    private static final List<JudgingCriterionRequest> DEFAULT_CRITERIA = List.of(
            new JudgingCriterionRequest("Bố cục & Ánh sáng",
                    "Đường dẫn, cân bằng khung hình, cách khai thác ánh sáng tự nhiên", 10, 30),
            new JudgingCriterionRequest("Cảm xúc & Kể chuyện",
                    "Thông điệp, khoảnh khắc và cảm xúc bức ảnh truyền tải", 10, 25),
            new JudgingCriterionRequest("Kỹ thuật phim",
                    "Phơi sáng đúng với film stock, cấu trúc hạt grain, màu và dải tông sau tráng scan", 10, 25),
            new JudgingCriterionRequest("Sáng tạo & Độc bản",
                    "Góc nhìn mới, tính nguyên bản của tác phẩm analog", 10, 20));

    private final CriteriaTemplateRepository templateRepository;
    private final JudgingCriterionService criterionService;

    public CriteriaTemplateService(CriteriaTemplateRepository templateRepository, JudgingCriterionService criterionService) {
        this.templateRepository = templateRepository;
        this.criterionService = criterionService;
    }

    public List<CriteriaTemplateResponse> getAll() {
        return templateRepository.findAllByOrderByDefaultTemplateDescNameAsc().stream()
                .map(CriteriaTemplateResponse::from)
                .toList();
    }

    public CriteriaTemplateResponse getById(String id) {
        return CriteriaTemplateResponse.from(require(id));
    }

    @Transactional
    public CriteriaTemplateResponse create(CriteriaTemplateRequest request) {
        JudgingCriterionService.validate(request.criteria());
        if (templateRepository.existsByNameIgnoreCase(request.name().trim())) {
            throw new ConflictException("Tên bộ tiêu chí mẫu đã tồn tại");
        }
        CriteriaTemplate template = new CriteriaTemplate();
        apply(template, request);
        return CriteriaTemplateResponse.from(templateRepository.save(template));
    }

    @Transactional
    public CriteriaTemplateResponse update(String id, CriteriaTemplateRequest request) {
        JudgingCriterionService.validate(request.criteria());
        CriteriaTemplate template = require(id);
        if (!template.getName().equalsIgnoreCase(request.name().trim())
                && templateRepository.existsByNameIgnoreCase(request.name().trim())) {
            throw new ConflictException("Tên bộ tiêu chí mẫu đã tồn tại");
        }
        apply(template, request);
        return CriteriaTemplateResponse.from(templateRepository.save(template));
    }

    @Transactional
    public void delete(String id) {
        CriteriaTemplate template = require(id);
        if (template.isDefaultTemplate()) {
            throw new ConflictException("Không thể xóa bộ tiêu chí mặc định");
        }
        templateRepository.delete(template);
    }

    /** Thay bộ tiêu chí của cuộc thi bằng bộ mẫu (cùng luật với PUT /criteria: chặn khi đã có phiếu chấm) */
    @Transactional
    public List<JudgingCriterionResponse> applyToContest(Long contestId, String templateId) {
        return criterionService.replace(contestId, toCriteriaRequest(require(templateId)));
    }

    /** Áp bộ mặc định nếu cuộc thi chưa có tiêu chí nào; trả về true khi đã áp */
    @Transactional
    public boolean applyDefaultIfMissing(Long contestId) {
        if (!criterionService.getByContest(contestId).isEmpty()) {
            return false;
        }
        criterionService.replace(contestId, toCriteriaRequest(ensureDefault()));
        return true;
    }

    /** Tạo bộ mặc định đặc thù ảnh phim nếu chưa có (gọi lúc khởi động) */
    @Transactional
    public CriteriaTemplate ensureDefault() {
        return templateRepository.findFirstByDefaultTemplateTrue().orElseGet(() -> {
            CriteriaTemplate template = new CriteriaTemplate();
            template.setDefaultTemplate(true);
            apply(template, new CriteriaTemplateRequest(DEFAULT_NAME, DEFAULT_DESCRIPTION, DEFAULT_CRITERIA));
            return templateRepository.save(template);
        });
    }

    private static void apply(CriteriaTemplate template, CriteriaTemplateRequest request) {
        template.setName(request.name().trim());
        template.setDescription(request.description() == null ? null : request.description().trim());
        List<JudgingCriterionRequest> items = request.criteria();
        template.setCriteria(new ArrayList<>(IntStream.range(0, items.size())
                .mapToObj(i -> new TemplateCriterion(
                        items.get(i).name().trim(),
                        items.get(i).description() == null ? null : items.get(i).description().trim(),
                        items.get(i).maxScore(),
                        items.get(i).weight(),
                        i))
                .toList()));
    }

    private static JudgingCriteriaRequest toCriteriaRequest(CriteriaTemplate template) {
        return new JudgingCriteriaRequest(template.getCriteria().stream()
                .sorted(java.util.Comparator.comparingInt(TemplateCriterion::displayOrder))
                .map(item -> new JudgingCriterionRequest(item.name(), item.description(), item.maxScore(), item.weight()))
                .toList());
    }

    private CriteriaTemplate require(String id) {
        return templateRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy bộ tiêu chí mẫu"));
    }
}
