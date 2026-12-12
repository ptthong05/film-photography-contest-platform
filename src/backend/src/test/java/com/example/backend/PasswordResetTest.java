package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.example.backend.dto.ForgotPasswordRequest;
import com.example.backend.dto.ResetPasswordRequest;
import com.example.backend.entity.PasswordResetToken;
import com.example.backend.entity.User;
import com.example.backend.enums.Role;
import com.example.backend.exception.BadRequestException;
import com.example.backend.exception.ResourceNotFoundException;
import com.example.backend.repository.PasswordResetTokenRepository;
import com.example.backend.repository.RefreshTokenRepository;
import com.example.backend.repository.UserRepository;
import com.example.backend.security.JwtService;
import com.example.backend.service.AuthService;
import com.example.backend.service.EventEmailService;

@ExtendWith(MockitoExtension.class)
class PasswordResetTest {

    @Mock UserRepository userRepository;
    @Mock RefreshTokenRepository refreshTokenRepository;
    @Mock PasswordResetTokenRepository passwordResetTokenRepository;
    @Mock EventEmailService eventEmailService;
    @Mock JwtService jwtService;

    PasswordEncoder passwordEncoder;
    AuthService authService;
    User user;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        authService = new AuthService(userRepository, refreshTokenRepository, passwordEncoder, jwtService);
        authService.setPasswordResetTokenRepository(passwordResetTokenRepository);
        authService.setEventEmailService(eventEmailService);

        user = new User();
        user.setId("u-part-01");
        user.setName("Thí Sinh");
        user.setEmail("participant@gmail.com");
        user.setPassword(passwordEncoder.encode("Oldpass@123"));
        user.setRole(Role.PARTICIPANT);
        user.setMustChangePassword(true);
    }

    @Test
    void requestPasswordResetStoresTokenAndSendsEmail() {
        when(userRepository.findByEmail("participant@gmail.com")).thenReturn(Optional.of(user));
        when(eventEmailService.sendPasswordResetEmail(eq("participant@gmail.com"), eq("Thí Sinh"), anyString(), anyString()))
                .thenReturn(new EventEmailService.EmailDispatchResult(true, "ptthong.www@gmail.com", "Sent"));

        var result = authService.requestPasswordReset(
                new ForgotPasswordRequest("participant@gmail.com", "http://localhost:5173"));

        assertThat(result.sent()).isTrue();
        ArgumentCaptor<PasswordResetToken> captor = ArgumentCaptor.forClass(PasswordResetToken.class);
        verify(passwordResetTokenRepository).deleteByUser(user);
        verify(passwordResetTokenRepository).save(captor.capture());

        PasswordResetToken saved = captor.getValue();
        assertThat(saved.getEmail()).isEqualTo("participant@gmail.com");
        assertThat(saved.getCode()).matches("\\d{6}");
        assertThat(saved.isUsed()).isFalse();
        assertThat(saved.getExpiresAt()).isAfter(Instant.now());
    }

    @Test
    void requestPasswordResetRejectsUnknownEmail() {
        when(userRepository.findByEmail("missing@gmail.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> authService.requestPasswordReset(
                new ForgotPasswordRequest("missing@gmail.com", "http://localhost:5173")))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void resetPasswordUpdatesUserPasswordInDatabaseAndMarksTokenUsed() {
        PasswordResetToken token = new PasswordResetToken();
        token.setUser(user);
        token.setEmail("participant@gmail.com");
        token.setCode("123456");
        token.setExpiresAt(Instant.now().plusSeconds(600));
        token.setUsed(false);

        when(passwordResetTokenRepository.findTopByEmailIgnoreCaseAndCodeAndUsedFalseOrderByCreatedAtDesc(
                "participant@gmail.com", "123456")).thenReturn(Optional.of(token));

        authService.resetPassword(new ResetPasswordRequest(
                "participant@gmail.com",
                "123456",
                "Newpass@999",
                "Newpass@999"));

        assertThat(passwordEncoder.matches("Newpass@999", user.getPassword())).isTrue();
        assertThat(user.getMustChangePassword()).isFalse();
        assertThat(token.isUsed()).isTrue();
        verify(userRepository).save(user);
        verify(passwordResetTokenRepository).save(token);
        verify(refreshTokenRepository).deleteByUser(user);
    }

    @Test
    void resetPasswordRejectsExpiredCode() {
        PasswordResetToken expired = new PasswordResetToken();
        expired.setUser(user);
        expired.setEmail("participant@gmail.com");
        expired.setCode("654321");
        expired.setExpiresAt(Instant.now().minusSeconds(10));
        expired.setUsed(false);

        when(passwordResetTokenRepository.findTopByEmailIgnoreCaseAndCodeAndUsedFalseOrderByCreatedAtDesc(
                "participant@gmail.com", "654321")).thenReturn(Optional.of(expired));

        assertThatThrownBy(() -> authService.resetPassword(new ResetPasswordRequest(
                "participant@gmail.com",
                "654321",
                "Newpass@999",
                "Newpass@999")))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("hết hạn");
    }
}
