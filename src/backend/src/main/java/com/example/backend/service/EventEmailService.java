package com.example.backend.service;

import com.example.backend.entity.ContestEvent;
import com.example.backend.entity.EventRegistration;
import com.example.backend.entity.SystemSetting;
import com.example.backend.exception.BadRequestException;
import com.example.backend.repository.SystemSettingRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

import java.util.List;
import java.util.Properties;
import java.util.regex.Pattern;

/**
 * Gửi thư mời chi tiết & thông tin sự kiện tới email người dùng đăng ký
 * bằng tài khoản email quản trị viên (mặc định ptthong.www@gmail.com).
 */
@Service
public class EventEmailService {

    private static final Logger log = LoggerFactory.getLogger(EventEmailService.class);
    private static final ObjectMapper SHARED_MAPPER = new ObjectMapper();
    public static final String DEFAULT_ADMIN_EMAIL = "ptthong.www@gmail.com";
    private static final String SETTING_EVENT_SENDER_EMAIL = "event.sender.email";
    private static final String SETTING_EVENT_MAIL_PASSWORD = "event.mail.app-password";
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    public record EmailDispatchResult(boolean sent, String senderEmail, String statusMessage) {
    }

    public record MailConfigStatus(String senderEmail, boolean hasAppPassword) {
    }

    private JavaMailSender mailSender;
    private SystemSettingRepository settingRepository;
    private String mailHost = "smtp.gmail.com";
    private int mailPort = 587;
    private String fromEmail = DEFAULT_ADMIN_EMAIL;
    private String mailPassword = "";

    @Autowired(required = false)
    public void setMailSender(JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    @Autowired(required = false)
    public void setSettingRepository(SystemSettingRepository settingRepository) {
        this.settingRepository = settingRepository;
    }

    @Value("${spring.mail.host:smtp.gmail.com}")
    public void setMailHost(String mailHost) {
        this.mailHost = (mailHost == null || mailHost.isBlank()) ? "smtp.gmail.com" : mailHost.trim();
    }

    @Value("${spring.mail.port:587}")
    public void setMailPort(int mailPort) {
        this.mailPort = mailPort > 0 ? mailPort : 587;
    }

    @Value("${app.mail.from:" + DEFAULT_ADMIN_EMAIL + "}")
    public void setFromEmail(String fromEmail) {
        this.fromEmail = (fromEmail == null || fromEmail.isBlank()) ? DEFAULT_ADMIN_EMAIL : fromEmail.trim();
    }

    @Value("${spring.mail.password:}")
    public void setMailPassword(String mailPassword) {
        this.mailPassword = mailPassword == null ? "" : mailPassword.replaceAll("\\s+", "");
    }

    public String getSenderEmail() {
        return readSetting(SETTING_EVENT_SENDER_EMAIL).orElse(fromEmail);
    }

    public boolean hasAppPassword() {
        return !resolveEffectiveAppPassword().isBlank();
    }

    public MailConfigStatus getMailConfigStatus() {
        return new MailConfigStatus(getSenderEmail(), hasAppPassword());
    }

    @Transactional
    public String updateSenderEmail(String rawEmail) {
        return updateMailConfig(rawEmail, null).senderEmail();
    }

    @Transactional
    public MailConfigStatus updateMailConfig(String rawEmail, String rawAppPassword) {
        String normalized = rawEmail == null ? "" : rawEmail.trim();
        if (normalized.isBlank() || !EMAIL_PATTERN.matcher(normalized).matches() || normalized.length() > 180) {
            throw new BadRequestException("Vui lòng nhập địa chỉ email gửi hợp lệ.");
        }
        this.fromEmail = normalized;
        saveSetting(SETTING_EVENT_SENDER_EMAIL, normalized);

        if (rawAppPassword != null && !rawAppPassword.isBlank()) {
            String cleanedPassword = rawAppPassword.replaceAll("\\s+", "");
            this.mailPassword = cleanedPassword;
            saveSetting(SETTING_EVENT_MAIL_PASSWORD, cleanedPassword);
        }
        return getMailConfigStatus();
    }

    public EmailDispatchResult sendTestEmail(String recipientEmail) {
        String recipient = recipientEmail == null ? "" : recipientEmail.trim();
        if (recipient.isBlank() || !EMAIL_PATTERN.matcher(recipient).matches()) {
            throw new BadRequestException("Vui lòng nhập địa chỉ email nhận thử nghiệm hợp lệ.");
        }
        String senderEmail = getSenderEmail();
        JavaMailSender activeSender = buildActiveMailSender(senderEmail);
        if (activeSender == null) {
            throw new BadRequestException(
                    "Chưa cấu hình Mật khẩu ứng dụng Gmail (App Password) cho " + senderEmail
                            + ". Vui lòng nhập App Password 16 ký tự để gửi email thật.");
        }
        try {
            MimeMessage message = activeSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(new InternetAddress(senderEmail, "Ban Tổ Chức FilmContest", "UTF-8"));
            helper.setReplyTo(senderEmail);
            helper.setTo(recipient);
            helper.setSubject("[Kiểm tra SMTP] Kết nối email sự kiện thành công");
            helper.setText(
                    "<div style=\"font-family:Arial,sans-serif;padding:20px;line-height:1.6\">"
                            + "<h2 style=\"color:#0B356B;margin-top:0\">Kết nối Gmail SMTP thành công!</h2>"
                            + "<p>Email kiểm tra này được gửi thật từ tài khoản Quản trị viên: <strong>"
                            + HtmlUtils.htmlEscape(senderEmail) + "</strong>.</p>"
                            + "<p>Hệ thống đã sẵn sàng gửi thư mời tự động khi người dùng đăng ký tham gia sự kiện.</p>"
                            + "</div>",
                    true);
            activeSender.send(message);
            return new EmailDispatchResult(true, senderEmail, "Đã gửi email kiểm tra thật tới " + recipient + "!");
        } catch (Exception ex) {
            log.error("Lỗi gửi test email từ {} tới {}: {}", senderEmail, recipient, ex.getMessage());
            throw new BadRequestException("Gửi email thất bại qua Gmail (" + senderEmail + "): " + ex.getMessage());
        }
    }

    public EmailDispatchResult sendEventInvitation(ContestEvent event, EventRegistration registration) {
        String senderEmail = getSenderEmail();
        if (event == null || registration == null || registration.getEmail() == null) {
            return new EmailDispatchResult(false, senderEmail, "Thiếu thông tin người nhận để gửi email.");
        }
        String recipient = registration.getEmail().trim();
        JavaMailSender activeSender = buildActiveMailSender(senderEmail);
        if (activeSender == null) {
            log.warn("Chưa cấu hình Mật khẩu ứng dụng Gmail (App Password) cho {}; chưa thể gửi SMTP tới {}.", senderEmail, recipient);
            return new EmailDispatchResult(
                    false,
                    senderEmail,
                    "Đăng ký thành công nhưng máy chủ chưa có Mật khẩu ứng dụng Gmail (App Password) cho "
                            + senderEmail + " nên chưa gửi được email thật tới " + recipient + ".");
        }

        try {
            MimeMessage message = activeSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(new InternetAddress(senderEmail, "Ban Tổ Chức FilmContest", "UTF-8"));
            helper.setReplyTo(senderEmail);
            helper.setTo(recipient);
            helper.setSubject("[Xác nhận đăng ký sự kiện] " + event.getTitle() + " · Mã vé " + registration.getTicketCode());
            helper.setText(buildInvitationHtml(event, registration, senderEmail), true);
            activeSender.send(message);
            log.info("Đã gửi email xác nhận đăng ký sự kiện #{} từ {} tới {}", event.getId(), senderEmail, recipient);
            return new EmailDispatchResult(
                    true,
                    senderEmail,
                    "Email xác nhận đăng ký & thông tin chi tiết sự kiện đã được gửi thật từ " + senderEmail + " tới " + recipient + ".");
        } catch (Exception ex) {
            log.error("Lỗi gửi thư mời sự kiện #{} từ {} tới {}: {}", event.getId(), senderEmail, recipient, ex.getMessage());
            return new EmailDispatchResult(
                    false,
                    senderEmail,
                    "Đăng ký thành công nhưng gửi email qua Gmail từ " + senderEmail + " gặp lỗi: " + ex.getMessage());
        }
    }

    public EmailDispatchResult sendPasswordResetEmail(
            String recipientEmail, String recipientName, String resetCode, String resetLink) {
        String recipient = recipientEmail == null ? "" : recipientEmail.trim();
        if (recipient.isBlank() || !EMAIL_PATTERN.matcher(recipient).matches()) {
            throw new BadRequestException("Địa chỉ email nhận mã khôi phục không hợp lệ.");
        }
        String senderEmail = getSenderEmail();
        JavaMailSender activeSender = buildActiveMailSender(senderEmail);
        if (activeSender == null) {
            throw new BadRequestException(
                    "Hệ thống chưa cấu hình Mật khẩu ứng dụng Gmail (App Password) cho " + senderEmail
                            + ". Vui lòng cấu hình trong Admin → Quản lý sự kiện để gửi email khôi phục mật khẩu.");
        }
        try {
            MimeMessage message = activeSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(new InternetAddress(senderEmail, "FilmContest Support", "UTF-8"));
            helper.setReplyTo(senderEmail);
            helper.setTo(recipient);
            helper.setSubject("[FilmContest] Khôi phục mật khẩu tài khoản của bạn");
            String safeName = HtmlUtils.htmlEscape(
                    recipientName == null || recipientName.isBlank() ? recipient : recipientName);
            String safeCode = HtmlUtils.htmlEscape(resetCode);
            String linkBlock = (resetLink != null && !resetLink.isBlank())
                    ? "<p style=\"margin:20px 0\"><a href=\"" + HtmlUtils.htmlEscape(resetLink)
                    + "\" style=\"display:inline-block;background:#2563EB;color:#FFFFFF;text-decoration:none;"
                    + "font-weight:bold;padding:12px 22px;border-radius:10px\">Đặt lại mật khẩu mới</a></p>"
                    : "";
            helper.setText(
                    "<div style=\"font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;"
                            + "border:1px solid #E2E8F0;border-radius:14px;color:#0F172A;line-height:1.6\">"
                            + "<h2 style=\"color:#0B356B;margin-top:0\">Yêu cầu đặt lại mật khẩu</h2>"
                            + "<p>Xin chào <strong>" + safeName + "</strong>,</p>"
                            + "<p>Hệ thống vừa nhận được yêu cầu quên mật khẩu cho tài khoản <strong>"
                            + HtmlUtils.htmlEscape(recipient) + "</strong>.</p>"
                            + "<p>Mã xác nhận khôi phục mật khẩu của bạn là:</p>"
                            + "<div style=\"background:#EFF6FF;border:1px dashed #2563EB;border-radius:12px;"
                            + "padding:14px 20px;text-align:center;font-size:28px;font-weight:800;letter-spacing:6px;color:#1D4ED8\">"
                            + safeCode + "</div>"
                            + linkBlock
                            + "<p style=\"font-size:13px;color:#475569\">Nhập mã xác nhận này cùng <strong>Mật khẩu mới</strong> "
                            + "và <strong>Nhập lại mật khẩu mới</strong> trên trang xác nhận để cập nhật mật khẩu vào hệ thống. "
                            + "Mã có hiệu lực trong <strong>15 phút</strong>.</p>"
                            + "<p style=\"font-size:12px;color:#64748B;margin-bottom:0\">"
                            + "Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này.</p>"
                            + "</div>",
                    true);
            activeSender.send(message);
            log.info("Đã gửi email khôi phục mật khẩu từ {} tới {}", senderEmail, recipient);
            return new EmailDispatchResult(
                    true,
                    senderEmail,
                    "Đã gửi email chứa mã xác nhận khôi phục mật khẩu tới " + recipient + ".");
        } catch (Exception ex) {
            log.error("Lỗi gửi email quên mật khẩu từ {} tới {}: {}", senderEmail, recipient, ex.getMessage());
            throw new BadRequestException("Gửi email khôi phục mật khẩu thất bại (" + senderEmail + "): " + ex.getMessage());
        }
    }

    private JavaMailSender buildActiveMailSender(String senderEmail) {
        String effectivePassword = resolveEffectiveAppPassword();
        if (effectivePassword.isBlank()) {
            return null;
        }
        if (mailSender != null && settingRepository == null) {
            return mailSender;
        }
        JavaMailSenderImpl dynamicSender = new JavaMailSenderImpl();
        dynamicSender.setHost(mailHost);
        dynamicSender.setPort(mailPort);
        dynamicSender.setUsername(senderEmail);
        dynamicSender.setPassword(effectivePassword);
        dynamicSender.setDefaultEncoding("UTF-8");
        Properties props = dynamicSender.getJavaMailProperties();
        props.put("mail.transport.protocol", "smtp");
        props.put("mail.smtp.auth", "true");
        props.put("mail.smtp.starttls.enable", "true");
        props.put("mail.smtp.starttls.required", "true");
        props.put("mail.smtp.connectiontimeout", "5000");
        props.put("mail.smtp.timeout", "8000");
        props.put("mail.smtp.writetimeout", "8000");
        return dynamicSender;
    }

    private String resolveEffectiveAppPassword() {
        String dbPass = readSetting(SETTING_EVENT_MAIL_PASSWORD).orElse("");
        if (!dbPass.isBlank()) {
            return dbPass.replaceAll("\\s+", "");
        }
        return mailPassword == null ? "" : mailPassword.replaceAll("\\s+", "");
    }

    private java.util.Optional<String> readSetting(String key) {
        if (settingRepository == null) {
            return java.util.Optional.empty();
        }
        try {
            return settingRepository.findById(key)
                    .map(SystemSetting::getValue)
                    .map(String::trim)
                    .filter(value -> !value.isBlank());
        } catch (Exception ex) {
            log.debug("Không đọc được {} từ CSDL: {}", key, ex.getMessage());
            return java.util.Optional.empty();
        }
    }

    private void saveSetting(String key, String value) {
        if (settingRepository == null) {
            return;
        }
        SystemSetting setting = settingRepository.findById(key).orElseGet(() -> {
            SystemSetting created = new SystemSetting();
            created.setKey(key);
            return created;
        });
        setting.setValue(value);
        settingRepository.save(setting);
    }

    private String buildScheduleSectionHtml(ContestEvent event) {
        if (event.getScheduleJson() == null || event.getScheduleJson().isBlank()) {
            return "";
        }
        try {
            List<EventService.ScheduleItem> items = SHARED_MAPPER.readValue(
                    event.getScheduleJson(), new TypeReference<>() {});
            if (items == null || items.isEmpty()) {
                return "";
            }
            StringBuilder rows = new StringBuilder();
            for (EventService.ScheduleItem item : items) {
                if (item == null) {
                    continue;
                }
                String time = HtmlUtils.htmlEscape(item.time() == null ? "" : item.time());
                String itemTitle = HtmlUtils.htmlEscape(item.title() == null ? "" : item.title());
                String itemDesc = HtmlUtils.htmlEscape(item.description() == null ? "" : item.description());
                rows.append("<li style=\"margin-bottom:8px;\">")
                        .append("<strong>").append(time).append("</strong>");
                if (!itemTitle.isBlank()) {
                    rows.append(" — <strong>").append(itemTitle).append("</strong>");
                }
                if (!itemDesc.isBlank()) {
                    rows.append("<br/><span style=\"color:#475569;font-size:13px;\">").append(itemDesc).append("</span>");
                }
                rows.append("</li>");
            }
            if (rows.length() == 0) {
                return "";
            }
            return """
                    <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:16px 0;">
                      <p style="margin:0 0 10px;font-weight:bold;color:#0B356B;">Lịch trình chi tiết sự kiện</p>
                      <ul style="margin:0;padding-left:18px;color:#1e293b;">%s</ul>
                    </div>
                    """.formatted(rows.toString());
        } catch (Exception ex) {
            return "";
        }
    }

    private String buildInvitationHtml(ContestEvent event, EventRegistration registration, String senderEmail) {
        String fullName = HtmlUtils.htmlEscape(registration.getFullName());
        String regEmail = HtmlUtils.htmlEscape(registration.getEmail());
        String regPhone = HtmlUtils.htmlEscape(registration.getPhone() == null ? "" : registration.getPhone());
        String title = HtmlUtils.htmlEscape(event.getTitle());
        String category = HtmlUtils.htmlEscape(event.getCategory());
        String date = HtmlUtils.htmlEscape(event.getEventDate());
        String time = HtmlUtils.htmlEscape(event.getEventTime());
        String address = HtmlUtils.htmlEscape(event.getAddress());
        String location = HtmlUtils.htmlEscape(event.getLocation());
        String fee = HtmlUtils.htmlEscape(event.getFee() == null || event.getFee().isBlank() ? "Miễn phí" : event.getFee());
        String speaker = HtmlUtils.htmlEscape(event.getSpeaker() == null || event.getSpeaker().isBlank() ? "Ban Tổ Chức FilmContest" : event.getSpeaker());
        String ticketCode = HtmlUtils.htmlEscape(registration.getTicketCode());
        String desc = HtmlUtils.htmlEscape(event.getDescription() == null ? "" : event.getDescription());
        String scheduleHtml = buildScheduleSectionHtml(event);
        String descHtml = desc.isBlank()
                ? ""
                : """
                  <p style="margin:14px 0 4px;"><strong>Thông tin giới thiệu:</strong></p>
                  <p style="margin:0 0 12px;color:#334155;">%s</p>
                  """.formatted(desc);

        return """
                <div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;color:#0f172a;background:#ffffff;">
                  <div style="background:#0B356B;padding:24px 28px;color:#ffffff;">
                    <p style="margin:0;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#93c5fd;font-weight:bold;">Xác nhận đăng ký sự kiện</p>
                    <h1 style="margin:8px 0 0;font-size:22px;line-height:1.35;">%s</h1>
                  </div>
                  <div style="padding:24px 28px;line-height:1.65;font-size:14px;">
                    <p>Kính gửi <strong>%s</strong>,</p>
                    <p>Hệ thống xin trân trọng <strong>xác nhận bạn đã đăng ký tham gia sự kiện</strong> <strong>%s</strong> (%s) thành công.</p>
                    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px 20px;margin:18px 0;">
                      <p style="margin:0 0 10px;font-weight:bold;color:#0B356B;">Thông tin chi tiết sự kiện &amp; vé tham dự</p>
                      <p style="margin:4px 0;"><strong>Mã vé xác nhận:</strong> <span style="font-family:monospace;font-size:15px;color:#1d4ed8;font-weight:bold;">%s</span></p>
                      <p style="margin:4px 0;"><strong>Ngày tham gia:</strong> %s</p>
                      <p style="margin:4px 0;"><strong>Giờ tham gia:</strong> %s</p>
                      <p style="margin:4px 0;"><strong>Địa điểm tổ chức:</strong> %s (%s)</p>
                      <p style="margin:4px 0;"><strong>Diễn giả / Điều phối:</strong> %s</p>
                      <p style="margin:4px 0;"><strong>Chi phí tham dự:</strong> %s</p>
                      <hr style="border:none;border-top:1px solid #e2e8f0;margin:12px 0;" />
                      <p style="margin:4px 0;"><strong>Người đăng ký:</strong> %s</p>
                      <p style="margin:4px 0;"><strong>Email:</strong> %s · <strong>Số điện thoại:</strong> %s</p>
                    </div>
                    %s
                    %s
                    <div style="background:#eff6ff;border-left:4px solid #2563eb;padding:12px 16px;border-radius:8px;margin:16px 0;">
                      <p style="margin:0;color:#1e3a8a;"><strong>Lưu ý khi tham gia:</strong><br/>Vui lòng có mặt trước giờ bắt đầu 15 phút và xuất trình mã vé <strong>%s</strong> tại bàn check-in sự kiện.</p>
                    </div>
                    <p style="margin-top:20px;font-size:12px;color:#64748b;">
                      Email xác nhận này được gửi tự động từ Quản trị viên: <strong>%s</strong>.<br/>
                      Mọi thắc mắc xin vui lòng phản hồi trực tiếp qua email này.
                    </p>
                  </div>
                </div>
                """.formatted(
                title, fullName, title, category, ticketCode, date, time,
                address, location, speaker, fee, fullName, regEmail, regPhone,
                scheduleHtml, descHtml, ticketCode, HtmlUtils.htmlEscape(senderEmail));
    }
}
