package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.example.backend.integration.AiVerificationReader;
import com.example.backend.repository.VerificationEventRepository;
import com.example.backend.service.ManualVerification;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.DefaultListableBeanFactory;

class ManualVerificationTest {
    @Test
    void absentAiProviderIsUnavailableWithoutFabricatedFlags() {
        var beans = new DefaultListableBeanFactory();
        var service =
                new ManualVerification(
                        mock(VerificationEventRepository.class),
                        beans.getBeanProvider(AiVerificationReader.class));
        var result = service.ai("submission");
        assertThat(result.state()).isEqualTo(AiVerificationReader.State.UNAVAILABLE);
        assertThat(result.duplicate()).isNull();
        assertThat(result.aiGenerated()).isNull();
    }
}
