package com.example.backend.config;

import com.example.backend.entity.User;
import com.example.backend.enums.Role;
import com.example.backend.repository.UserRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@Profile({"dev", "demo"})
@Order(Ordered.HIGHEST_PRECEDENCE)
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public DataInitializer(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        // Tài khoản chính thức dễ nhớ
        seedUserIfNotExists("Quản Trị Viên", "admin@gmail.com", "0900000001", "123456", Role.ADMIN, false);
        seedUserIfNotExists("Ban Tổ Chức", "organizer@gmail.com", "0900000002", "123456", Role.ORGANIZER, true);
        seedUserIfNotExists("Ban Giám Khảo", "judge@gmail.com", "0900000003", "123456", Role.JUDGE, true);
        seedUserIfNotExists("Thí Sinh", "participant@gmail.com", "0900000004", "123456", Role.PARTICIPANT, false);

        // Tài khoản theo tên demo hệ thống
        seedUserIfNotExists("Nguyễn Văn A", "nguyenvana@example.com", "0901234567", "123456", Role.ADMIN, false);
        seedUserIfNotExists("Ngô Văn M", "ngovanm@example.com", null, "123456", Role.ADMIN, false);
        seedUserIfNotExists("Võ Thị I", "vothii@example.com", null, "123456", Role.ORGANIZER, true);
        seedUserIfNotExists("Phạm Thị Dung", "phamthidung@example.com", "0901234568", "123456", Role.ORGANIZER, true);
        seedUserIfNotExists("Trần Thị Bình", "tranthibinh@filmcontest.vn", "0901234569", "123456", Role.JUDGE, true);
        seedUserIfNotExists("Phạm Thị Dung", "dung.pt@filmcontest.vn", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists(
                "Hồ Thanh Bình", "thanhbinh.photo@filmcontest.vn", "0901234570",
                "123456", Role.PARTICIPANT, false);

        // Tài khoản khớp danh sách mẫu đang dùng ở Organizer frontend.
        seedUserIfNotExists("Nguyễn Văn A", "nguyenvana@gmail.com", null, "123456", Role.ORGANIZER, true);

        seedUserIfNotExists("Lê Minh Cường", "cuong.lm@filmcontest.vn", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Đỗ Thị Hương", "huong.dt@filmcontest.vn", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Trần Văn Hùng", "hung.tv@filmcontest.vn", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Trần Quang Huy", "huy.tq@gmail.com", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Lê Thị Mai", "mai.lt@gmail.com", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Nguyễn Hoàng Nam", "nam.nh@gmail.com", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Phạm Thu Trang", "trang.pt@gmail.com", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Đỗ Khánh Quân", "quan.dk@gmail.com", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Bùi Minh Khoa", "khoa.bm@filmcontest.vn", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Nguyễn Thảo Vy", "vy.nt@filmcontest.vn", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Võ Thành Đạt", "dat.vt@filmcontest.vn", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Hoàng Minh Khang", "khang.hm@filmcontest.vn", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Trương Thu Hà", "ha.tt@filmcontest.vn", null, "123456", Role.JUDGE, true);
        seedUserIfNotExists("Đặng Quốc Bảo", "bao.dq@filmcontest.vn", null, "123456", Role.JUDGE, true);

        seedUserIfNotExists("Trần Minh Quân", "quantran@gmail.com", null, "123456", Role.PARTICIPANT, false);
        seedUserIfNotExists("Lê Thu Hà", "ha.le@gmail.com", null, "123456", Role.PARTICIPANT, false);
        seedUserIfNotExists("Nguyễn Hoàng Nam", "nam.ng@gmail.com", null, "123456", Role.PARTICIPANT, false);
        seedUserIfNotExists("Phạm Thị Dung", "dung.pt@gmail.com", null, "123456", Role.PARTICIPANT, false, "LOCKED");
        seedUserIfNotExists("Đỗ Minh Đức", "duc.dm@gmail.com", null, "123456", Role.PARTICIPANT, false);
    }

    private void seedUserIfNotExists(
            String name,
            String email,
            String phone,
            String rawPassword,
            Role role,
            boolean mustChangePassword) {
        seedUserIfNotExists(name, email, phone, rawPassword, role, mustChangePassword, "ACTIVE");
    }

    private void seedUserIfNotExists(
            String name,
            String email,
            String phone,
            String rawPassword,
            Role role,
            boolean mustChangePassword,
            String status) {
        if (!userRepository.existsByEmail(email)) {
            User user = new User();
            user.setName(name);
            user.setEmail(email);
            user.setPhone(phone);
            user.setPassword(passwordEncoder.encode(rawPassword));
            user.setRole(role);
            user.setStatus(status);
            user.setMustChangePassword(mustChangePassword);
            userRepository.save(user);
        }
    }
}
