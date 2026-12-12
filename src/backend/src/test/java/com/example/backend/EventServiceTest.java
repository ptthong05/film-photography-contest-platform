package com.example.backend;

import com.example.backend.entity.ContestEvent;
import com.example.backend.entity.EventRegistration;
import com.example.backend.enums.Role;
import com.example.backend.exception.ConflictException;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.ContestEventRepository;
import com.example.backend.repository.EventRegistrationRepository;
import com.example.backend.security.AuthenticatedUser;
import com.example.backend.service.EventEmailService;
import com.example.backend.service.EventService;
import com.example.backend.service.EventService.EventDto;
import com.example.backend.service.EventService.EventRequest;
import com.example.backend.service.EventService.RegisterEventRequest;
import com.example.backend.service.EventService.RegisterEventResponse;
import com.example.backend.service.EventService.ScheduleItem;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EventServiceTest {

    @Mock ContestEventRepository eventRepository;
    @Mock EventRegistrationRepository registrationRepository;
    @Mock EventEmailService eventEmailService;
    @Mock ActivityLogRepository activityLogRepository;

    EventService service;

    @BeforeEach
    void setUp() {
        service = new EventService(eventRepository, registrationRepository, eventEmailService, activityLogRepository);
    }

    @Test
    void adminCreatesEventAndAuditLogIsRecorded() {
        when(eventRepository.save(any(ContestEvent.class))).thenAnswer(inv -> {
            ContestEvent ev = inv.getArgument(0);
            ev.setId(101L);
            return ev;
        });

        AuthenticatedUser admin = new AuthenticatedUser("admin-1", "admin@gmail.com", Role.ADMIN);
        EventDto created = service.createEvent(new EventRequest(
                "Workshop Darkroom 35mm",
                "Workshop",
                "30/12/2026",
                "09:00 - 12:00",
                "TP.HCM",
                "42 Nguyễn Huệ",
                null,
                "Miễn phí",
                30,
                "chỗ",
                "Đang mở đăng ký",
                "Thực hành phòng tối",
                "NSNA Minh",
                "Mang theo 1 cuộn phim B&W",
                java.util.List.of(new ScheduleItem("09:00 - 10:00", "Khai mạc", "Giới thiệu phòng tối"))
        ), admin);

        assertThat(created.id()).isEqualTo("101");
        assertThat(created.title()).isEqualTo("Workshop Darkroom 35mm");
        verify(activityLogRepository).save(any());
    }

    @Test
    void registerSendsInvitationFromAdminEmailAndUpdatesSlots() {
        ContestEvent ev = new ContestEvent();
        ev.setId(5L);
        ev.setTitle("Hanoi Photowalk");
        ev.setCategory("Photowalk");
        ev.setEventDate("20/12/2026");
        ev.setEventTime("07:00 - 10:00");
        ev.setLocation("Hà Nội");
        ev.setAddress("Hồ Hoàn Kiếm");
        ev.setFee("Miễn phí");
        ev.setCurrentSlots(0);
        ev.setMaxSlots(1);
        ev.setUnit("người");
        ev.setStatus("Đang mở đăng ký");

        when(eventRepository.findById(5L)).thenReturn(Optional.of(ev));
        when(registrationRepository.existsByEventIdAndEmailIgnoreCase(eq(5L), eq("user@test.vn"))).thenReturn(false);
        when(eventRepository.save(any(ContestEvent.class))).thenAnswer(inv -> inv.getArgument(0));
        when(registrationRepository.save(any(EventRegistration.class))).thenAnswer(inv -> {
            EventRegistration reg = inv.getArgument(0);
            if (reg.getId() == null) {
                reg.setId(1L);
            }
            return reg;
        });
        when(eventEmailService.sendEventInvitation(any(), any())).thenReturn(
                new EventEmailService.EmailDispatchResult(
                        true,
                        "ptthong.www@gmail.com",
                        "Đã gửi thư mời từ ptthong.www@gmail.com"));

        RegisterEventResponse res = service.register(
                5L,
                new RegisterEventRequest("Nguyễn Văn A", "User@Test.vn", "0912345678"));

        assertThat(res.event().currentSlots()).isEqualTo(1);
        assertThat(res.event().status()).isEqualTo("Đã hết chỗ");
        assertThat(res.registration().email()).isEqualTo("user@test.vn");
        assertThat(res.registration().emailSent()).isTrue();
        assertThat(res.registration().senderEmail()).isEqualTo("ptthong.www@gmail.com");

        when(registrationRepository.existsByEventIdAndEmailIgnoreCase(eq(5L), eq("user@test.vn"))).thenReturn(true);
        ev.setMaxSlots(5);
        ev.setStatus("Đang mở đăng ký");
        assertThatThrownBy(() -> service.register(
                5L,
                new RegisterEventRequest("Nguyễn Văn A", "user@test.vn", "0912345678")))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Vui lòng kiểm tra email");

        when(registrationRepository.existsByEventIdAndEmailIgnoreCase(eq(5L), eq("other@test.vn"))).thenReturn(false);
        when(registrationRepository.existsByEventIdAndPhone(eq(5L), eq("0912345678"))).thenReturn(true);
        assertThatThrownBy(() -> service.register(
                5L,
                new RegisterEventRequest("Nguyễn Văn B", "other@test.vn", "0912 345 678")))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("Vui lòng kiểm tra email");
    }
}
