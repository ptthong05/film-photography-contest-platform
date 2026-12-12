package com.example.backend.service;

import com.example.backend.entity.ActivityLog;
import com.example.backend.entity.ContestEvent;
import com.example.backend.entity.EventRegistration;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ConflictException;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.ContestEventRepository;
import com.example.backend.repository.EventRegistrationRepository;
import com.example.backend.security.AuthenticatedUser;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;

@Service
public class EventService {

    private static final ObjectMapper SHARED_MAPPER = new ObjectMapper();

    public record ScheduleItem(
            String time,
            String title,
            String description
    ) {
    }

    public record EventRequest(
            @NotBlank(message = "Tên sự kiện không được để trống") @Size(max = 220) String title,
            @NotBlank(message = "Loại sự kiện không được để trống") @Size(max = 60) String category,
            @NotBlank(message = "Ngày diễn ra không được để trống") @Size(max = 80) String date,
            @NotBlank(message = "Thời gian không được để trống") @Size(max = 80) String time,
            @NotBlank(message = "Tỉnh/Thành phố không được để trống") @Size(max = 120) String location,
            @NotBlank(message = "Địa chỉ chi tiết không được để trống") @Size(max = 300) String address,
            String thumbnail,
            @Size(max = 150) String fee,
            @Min(value = 1, message = "Số chỗ tối đa phải lớn hơn 0") int maxSlots,
            @Size(max = 40) String unit,
            @Size(max = 60) String status,
            String description,
            @Size(max = 160) String speaker,
            String invitationMessage,
            List<ScheduleItem> schedule
    ) {
    }

    public record RegisterEventRequest(
            @NotBlank(message = "Vui lòng nhập họ và tên") @Size(max = 150) String fullName,
            @NotBlank(message = "Vui lòng nhập email") @Email(message = "Email không hợp lệ") @Size(max = 180) String email,
            @NotBlank(message = "Vui lòng nhập số điện thoại") @Size(max = 30) String phone
    ) {
    }

    public record EventDto(
            String id,
            String title,
            String category,
            String date,
            String time,
            String location,
            String address,
            String thumbnail,
            String fee,
            int currentSlots,
            int maxSlots,
            String unit,
            String slots,
            String status,
            String description,
            String speaker,
            String invitationMessage,
            List<ScheduleItem> schedule,
            Instant createdAt
    ) {
        public static EventDto fromEntity(ContestEvent entity) {
            String unit = (entity.getUnit() == null || entity.getUnit().isBlank()) ? "chỗ" : entity.getUnit();
            String resolvedStatus = entity.getCurrentSlots() >= entity.getMaxSlots()
                    ? "Đã hết chỗ"
                    : (entity.getStatus() == null || entity.getStatus().isBlank() ? "Đang mở đăng ký" : entity.getStatus());
            return new EventDto(
                    String.valueOf(entity.getId()),
                    entity.getTitle(),
                    entity.getCategory(),
                    entity.getEventDate(),
                    entity.getEventTime(),
                    entity.getLocation(),
                    entity.getAddress(),
                    entity.getThumbnail(),
                    entity.getFee(),
                    entity.getCurrentSlots(),
                    entity.getMaxSlots(),
                    unit,
                    entity.getCurrentSlots() + "/" + entity.getMaxSlots() + " " + unit,
                    resolvedStatus,
                    entity.getDescription(),
                    entity.getSpeaker(),
                    entity.getInvitationMessage(),
                    parseSchedule(entity.getScheduleJson()),
                    entity.getCreatedAt()
            );
        }
    }

    public record EventRegistrationDto(
            Long id,
            String eventId,
            String fullName,
            String email,
            String phone,
            String ticketCode,
            boolean emailSent,
            String senderEmail,
            String emailStatusMessage,
            Instant registeredAt
    ) {
        public static EventRegistrationDto fromEntity(EventRegistration reg) {
            return new EventRegistrationDto(
                    reg.getId(),
                    String.valueOf(reg.getEventId()),
                    reg.getFullName(),
                    reg.getEmail(),
                    reg.getPhone(),
                    reg.getTicketCode(),
                    reg.isEmailSent(),
                    reg.getSenderEmail(),
                    reg.getEmailStatusMessage(),
                    reg.getRegisteredAt()
            );
        }
    }

    public record RegisterEventResponse(
            EventDto event,
            EventRegistrationDto registration
    ) {
    }

    private final ContestEventRepository eventRepository;
    private final EventRegistrationRepository registrationRepository;
    private final EventEmailService eventEmailService;
    private final ActivityLogRepository activityLogRepository;

    public EventService(
            ContestEventRepository eventRepository,
            EventRegistrationRepository registrationRepository,
            EventEmailService eventEmailService,
            ActivityLogRepository activityLogRepository) {
        this.eventRepository = eventRepository;
        this.registrationRepository = registrationRepository;
        this.eventEmailService = eventEmailService;
        this.activityLogRepository = activityLogRepository;
    }

    @PostConstruct
    @Transactional
    public void seedInitialEventsIfEmpty() {
        if (eventRepository.count() > 0) {
            return;
        }
        eventRepository.saveAll(List.of(
                buildDefaultEvent(
                        "Workshop: Nghệ thuật tráng & rọi ảnh phim Đen Trắng thủ công",
                        "Workshop", "25/12/2026", "09:00 - 15:30", "TP. Hồ Chí Minh",
                        "Darkroom Studio, 42 Nguyễn Huệ, Quận 1",
                        "https://images.unsplash.com/photo-1542038784456-1ea8e935640e?auto=format&fit=crop&w=800&q=80",
                        "350.000 VNĐ (Bao gồm hóa chất & giấy rọi)", 19, 20, "chỗ", "Đang mở đăng ký",
                        "Trực tiếp tự tay pha hóa chất, tráng cuộn film 35mm B&W và thực hành rọi bức ảnh đầu tiên trên máy phóng ảnh cơ học dưới ánh đèn đỏ phòng tối.",
                        "NSNA. Nguyễn Văn Minh",
                        List.of(
                                new ScheduleItem("09:00 - 09:30", "Check-in & Giới thiệu phòng tối", "Nhận bộ dụng cụ thực hành, cuộn phim 35mm và làm quen thiết bị rọi ảnh."),
                                new ScheduleItem("09:30 - 12:00", "Thực hành pha hóa chất & tráng film", "Hướng dẫn cân bằng nhiệt độ, lắc tank và tráng cuộn phim Đen Trắng."),
                                new ScheduleItem("13:30 - 15:30", "Rọi ảnh thủ công dưới đèn đỏ", "Thực hành phơi sáng giấy ảnh, phát hiện ảnh và mang thành phẩm về.")
                        )),
                buildDefaultEvent(
                        "Hanoi Autumn Photowalk: Bắt trọn khoảnh khắc phố cổ",
                        "Photowalk", "28/12/2026", "06:30 - 11:00", "Hà Nội",
                        "Xuất phát từ Vườn hoa Lý Thái Tổ, Hoàn Kiếm",
                        "https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=800&q=80",
                        "Miễn phí tham gia", 78, 80, "người", "Đang mở đăng ký",
                        "Cùng cộng đồng yêu nhiếp ảnh dạo bước qua từng góc phố Hà Nội, trao đổi cuộn phim và kinh nghiệm đo sáng thực tế.",
                        "CLB Film Hà Nội & FilmContest",
                        List.of(
                                new ScheduleItem("06:30 - 07:00", "Tập trung & Phát bản đồ tuyến đi", "Điểm danh, chia nhóm theo tốc độ di chuyển và phát dây đeo thẻ."),
                                new ScheduleItem("07:00 - 09:30", "Photowalk quanh Hồ Gươm & Phố Cổ", "Ghi lại nhịp sống buổi sáng phố cổ cùng cố vấn đo sáng ánh sáng tự nhiên."),
                                new ScheduleItem("09:30 - 11:00", "Cà phê giao lưu & Review film", "Thưởng thức cà phê trứng, chia sẻ kinh nghiệm chọn film và ống kính.")
                        )),
                buildDefaultEvent(
                        "Triển lãm ảnh phim nghệ thuật: \"Hạt Phim & Thời Gian\"",
                        "Triển lãm", "05/01 - 12/01/2027", "08:30 - 20:00 hàng ngày", "Đà Nẵng",
                        "Trung tâm Văn hóa & Nghệ thuật Đương đại, Đường Bạch Đằng",
                        "https://images.unsplash.com/photo-1518998053901-5348d3961a04?auto=format&fit=crop&w=800&q=80",
                        "Miễn phí vào cửa", 145, 150, "vé", "Đang mở đăng ký",
                        "Trưng bày các tác phẩm phim tiêu biểu đạt giải thưởng cao nhất qua các cuộc thi, in rọi khổ lớn trên giấy mỹ thuật cao cấp.",
                        "Hội đồng Giám khảo FilmContest",
                        List.of(
                                new ScheduleItem("08:30 - 09:30", "Lễ khai mạc & Cắt băng triển lãm", "Giới thiệu bộ sưu tập ảnh phim đạt giải Top 1–4 qua các mùa thi."),
                                new ScheduleItem("09:30 - 17:00", "Tham quan không gian trưng bày", "Chiêm ngưỡng bản rọi khổ lớn kèm câu chuyện hậu trường và thông số film."),
                                new ScheduleItem("17:00 - 20:00", "Talkshow cùng Ban giám khảo", "Giao lưu và hỏi đáp cùng các nghệ sĩ nhiếp ảnh phim.")
                        )),
                buildDefaultEvent(
                        "Đêm Gala Vinh danh & Trao giải Cuộc thi Ảnh Phim",
                        "Gala trao giải", "20/01/2027", "18:30 - 22:00", "TP. Hồ Chí Minh",
                        "Grand Ballroom, Khách sạn Nikko Saigon",
                        "https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=800&q=80",
                        "Thư mời & Khách danh dự", 112, 120, "khách mời", "Đang mở đăng ký",
                        "Đêm tiệc trang trọng công bố những nhiếp ảnh gia xuất sắc nhất, giao lưu cùng hội đồng giám khảo và trưng bày ảnh đoạt giải.",
                        "Ban Tổ chức FilmContest",
                        List.of(
                                new ScheduleItem("18:30 - 19:15", "Đón khách & Thảm đỏ triển lãm", "Check-in mã vé, chụp ảnh lưu niệm và thưởng thức tiệc nhẹ."),
                                new ScheduleItem("19:15 - 20:45", "Vinh danh & Trao giải Top 1–4", "Công bố giải Nhất, Nhì, Ba, Khuyến khích và trao cúp lưu niệm."),
                                new ScheduleItem("20:45 - 22:00", "Tiệc giao lưu cộng đồng Analog", "Kết nối tác giả đạt giải, nhà tài trợ lab tráng và khách mời.")
                        ))
        ));
    }

    @Transactional(readOnly = true)
    public List<EventDto> getAllEvents() {
        return eventRepository.findAllByOrderByIdDesc().stream().map(EventDto::fromEntity).toList();
    }

    @Transactional(readOnly = true)
    public EventDto getEventById(Long eventId) {
        return EventDto.fromEntity(requireEvent(eventId));
    }

    @Transactional
    public EventDto createEvent(EventRequest request, AuthenticatedUser admin) {
        ContestEvent entity = new ContestEvent();
        applyRequest(entity, request);
        entity.setCurrentSlots(0);
        entity.setCreatedById(admin == null ? "ADMIN" : admin.id());
        ContestEvent saved = eventRepository.save(entity);

        logAdminAction(admin, "EVENT_CREATED", String.valueOf(saved.getId()), "Tạo sự kiện mới: " + saved.getTitle());
        return EventDto.fromEntity(saved);
    }

    @Transactional
    public EventDto updateEvent(Long eventId, EventRequest request, AuthenticatedUser admin) {
        ContestEvent entity = requireEvent(eventId);
        applyRequest(entity, request);
        if (entity.getCurrentSlots() >= entity.getMaxSlots()) {
            entity.setStatus("Đã hết chỗ");
        }
        ContestEvent saved = eventRepository.save(entity);
        logAdminAction(admin, "EVENT_UPDATED", String.valueOf(saved.getId()), "Cập nhật sự kiện: " + saved.getTitle());
        return EventDto.fromEntity(saved);
    }

    @Transactional
    public void deleteEvent(Long eventId, AuthenticatedUser admin) {
        ContestEvent entity = requireEvent(eventId);
        registrationRepository.deleteByEventId(eventId);
        eventRepository.delete(entity);
        logAdminAction(admin, "EVENT_DELETED", String.valueOf(eventId), "Xoá sự kiện: " + entity.getTitle());
    }

    @Transactional(readOnly = true)
    public List<EventRegistrationDto> getRegistrations(Long eventId) {
        requireEvent(eventId);
        return registrationRepository.findByEventIdOrderByRegisteredAtDesc(eventId).stream()
                .map(EventRegistrationDto::fromEntity)
                .toList();
    }

    @Transactional
    public RegisterEventResponse register(Long eventId, RegisterEventRequest request) {
        ContestEvent event = requireEvent(eventId);
        if (event.getCurrentSlots() >= event.getMaxSlots() || "Đã hết chỗ".equalsIgnoreCase(event.getStatus())) {
            throw new BadRequestException("Sự kiện đã đủ số lượng đăng ký tối đa.");
        }
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        String normalizedPhone = normalizePhone(request.phone());
        boolean emailExists = registrationRepository.existsByEventIdAndEmailIgnoreCase(eventId, normalizedEmail);
        boolean phoneExists = !normalizedPhone.isEmpty()
                && (registrationRepository.existsByEventIdAndPhone(eventId, normalizedPhone)
                        || registrationRepository.findByEventIdOrderByRegisteredAtDesc(eventId).stream()
                                .anyMatch(existing -> normalizePhone(existing.getPhone()).equals(normalizedPhone)));
        if (emailExists || phoneExists) {
            throw new ConflictException(
                    "Bạn đã đăng ký sự kiện này rồi! Vui lòng kiểm tra email của bạn để xem thông tin vé và thư mời.");
        }

        int nextSlots = event.getCurrentSlots() + 1;
        event.setCurrentSlots(nextSlots);
        if (nextSlots >= event.getMaxSlots()) {
            event.setStatus("Đã hết chỗ");
        }
        ContestEvent savedEvent = eventRepository.save(event);

        EventRegistration registration = new EventRegistration();
        registration.setEventId(eventId);
        registration.setFullName(request.fullName().trim());
        registration.setEmail(normalizedEmail);
        registration.setPhone(normalizedPhone.isEmpty() ? request.phone().trim() : normalizedPhone);
        registration.setTicketCode("#FC-EV" + eventId + "-" + String.format("%04d", nextSlots));
        EventRegistration savedReg = registrationRepository.save(registration);

        EventEmailService.EmailDispatchResult emailResult =
                eventEmailService.sendEventInvitation(savedEvent, savedReg);
        savedReg.setEmailSent(emailResult.sent());
        savedReg.setSenderEmail(emailResult.senderEmail());
        savedReg.setEmailStatusMessage(emailResult.statusMessage());
        savedReg = registrationRepository.save(savedReg);

        return new RegisterEventResponse(EventDto.fromEntity(savedEvent), EventRegistrationDto.fromEntity(savedReg));
    }

    private ContestEvent requireEvent(Long eventId) {
        return eventRepository.findById(eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Không tìm thấy sự kiện"));
    }

    private void applyRequest(ContestEvent entity, EventRequest request) {
        entity.setTitle(request.title().trim());
        entity.setCategory(request.category().trim());
        entity.setEventDate(request.date().trim());
        entity.setEventTime(request.time().trim());
        entity.setLocation(request.location().trim());
        entity.setAddress(request.address().trim());
        String thumb = request.thumbnail() == null ? "" : request.thumbnail().trim();
        entity.setThumbnail(thumb.isEmpty()
                ? "https://images.unsplash.com/photo-1542038784456-1ea8e935640e?auto=format&fit=crop&w=800&q=80"
                : thumb);
        entity.setFee((request.fee() == null || request.fee().isBlank()) ? "Miễn phí tham gia" : request.fee().trim());
        entity.setMaxSlots(request.maxSlots());
        entity.setUnit((request.unit() == null || request.unit().isBlank()) ? "chỗ" : request.unit().trim());
        entity.setStatus((request.status() == null || request.status().isBlank()) ? "Đang mở đăng ký" : request.status().trim());
        entity.setDescription(request.description() == null ? "" : request.description().trim());
        entity.setSpeaker(request.speaker() == null ? "" : request.speaker().trim());
        entity.setInvitationMessage(request.invitationMessage() == null ? "" : request.invitationMessage().trim());
        entity.setScheduleJson(serializeSchedule(request.schedule()));
    }

    private void logAdminAction(AuthenticatedUser admin, String action, String targetId, String details) {
        ActivityLog log = new ActivityLog();
        log.setActorId(admin == null ? "ADMIN" : admin.id());
        log.setActorRole("ADMIN");
        log.setAction(action);
        log.setTargetType("EVENT");
        log.setTargetId(targetId);
        log.setDetails(details);
        activityLogRepository.save(log);
    }

    private static ContestEvent buildDefaultEvent(
            String title, String category, String date, String time, String location, String address,
            String thumbnail, String fee, int currentSlots, int maxSlots, String unit, String status,
            String description, String speaker, List<ScheduleItem> schedule) {
        ContestEvent ev = new ContestEvent();
        ev.setTitle(title);
        ev.setCategory(category);
        ev.setEventDate(date);
        ev.setEventTime(time);
        ev.setLocation(location);
        ev.setAddress(address);
        ev.setThumbnail(thumbnail);
        ev.setFee(fee);
        ev.setCurrentSlots(currentSlots);
        ev.setMaxSlots(maxSlots);
        ev.setUnit(unit);
        ev.setStatus(status);
        ev.setDescription(description);
        ev.setSpeaker(speaker);
        ev.setInvitationMessage("Vui lòng mang theo mã vé khi tới điểm check-in trước giờ khai mạc 15 phút.");
        ev.setScheduleJson(serializeSchedule(schedule));
        ev.setCreatedById("SYSTEM");
        return ev;
    }

    private static String normalizePhone(String phone) {
        if (phone == null) {
            return "";
        }
        return phone.replaceAll("[^0-9+]", "").trim();
    }

    private static List<ScheduleItem> parseSchedule(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            List<ScheduleItem> items = SHARED_MAPPER.readValue(json, new TypeReference<List<ScheduleItem>>() {});
            return items == null ? List.of() : items;
        } catch (Exception ignored) {
            return List.of();
        }
    }

    private static String serializeSchedule(List<ScheduleItem> schedule) {
        if (schedule == null || schedule.isEmpty()) {
            return "[]";
        }
        List<ScheduleItem> clean = schedule.stream()
                .filter(item -> item != null && ((item.time() != null && !item.time().isBlank())
                        || (item.title() != null && !item.title().isBlank())))
                .map(item -> new ScheduleItem(
                        item.time() == null ? "" : item.time().trim(),
                        item.title() == null ? "" : item.title().trim(),
                        item.description() == null ? "" : item.description().trim()))
                .toList();
        try {
            return SHARED_MAPPER.writeValueAsString(clean);
        } catch (Exception ignored) {
            return "[]";
        }
    }
}
