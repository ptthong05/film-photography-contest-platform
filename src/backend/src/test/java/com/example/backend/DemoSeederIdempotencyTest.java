package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

import com.example.backend.config.DataInitializer;
import com.example.backend.config.DemoContestSeeder;
import com.example.backend.entity.Category;
import com.example.backend.entity.Contest;
import com.example.backend.entity.User;
import com.example.backend.repository.ActivityLogRepository;
import com.example.backend.repository.AiAnalysisResultRepository;
import com.example.backend.repository.CategoryRepository;
import com.example.backend.repository.ContestRepository;
import com.example.backend.repository.ContestResultRepository;
import com.example.backend.repository.SubmissionRepository;
import com.example.backend.repository.UserRepository;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@ExtendWith(MockitoExtension.class)
class DemoSeederIdempotencyTest {

    @Mock CategoryRepository categories;
    @Mock ContestRepository contests;
    @Mock UserRepository users;
    @Mock SubmissionRepository submissions;
    @Mock ContestResultRepository contestResults;
    @Mock AiAnalysisResultRepository aiAnalysisResults;
    @Mock ActivityLogRepository activityLogs;
    @Mock PasswordEncoder passwordEncoder;

    final Map<String, Category> savedCategories = new HashMap<>();
    final Map<String, Contest> savedContests = new HashMap<>();
    final Set<String> savedUserEmails = new HashSet<>();

    @Test
    void demoContestSeederIsDevOnlyAndDoesNotDuplicateItsThirteenContests() {
        configureContestRepositories();
        when(users.findByEmail(anyString())).thenReturn(Optional.empty());

        Profile profile = DemoContestSeeder.class.getAnnotation(Profile.class);
        assertThat(profile.value()).containsExactlyInAnyOrder("dev", "demo");

        DemoContestSeeder seeder = new DemoContestSeeder(categories, contests, users, submissions, contestResults, aiAnalysisResults, activityLogs);
        seeder.run();
        seeder.run();

        assertThat(savedContests).hasSize(13);
        verify(contests, times(13)).save(any(Contest.class));
    }

    @Test
    void demoAccountInitializerIsDevOnlyIdempotentAndStoresEncodedPasswords() {
        when(users.existsByEmail(anyString())).thenAnswer(invocation ->
                savedUserEmails.contains(normalize(invocation.getArgument(0))));
        when(users.save(any(User.class))).thenAnswer(invocation -> {
            User user = invocation.getArgument(0);
            savedUserEmails.add(normalize(user.getEmail()));
            return user;
        });
        when(passwordEncoder.encode(anyString())).thenReturn("encoded-demo-password");

        Profile profile = DataInitializer.class.getAnnotation(Profile.class);
        assertThat(profile.value()).containsExactlyInAnyOrder("dev", "demo");

        DataInitializer initializer = new DataInitializer(users, passwordEncoder);
        initializer.run();
        int firstRunUserCount = savedUserEmails.size();
        initializer.run();

        assertThat(firstRunUserCount).isEqualTo(31);
        assertThat(savedUserEmails).hasSize(firstRunUserCount);
        ArgumentCaptor<User> userCaptor = ArgumentCaptor.forClass(User.class);
        verify(users, times(firstRunUserCount)).save(userCaptor.capture());
        assertThat(userCaptor.getAllValues())
                .allSatisfy(user -> assertThat(user.getPassword()).isEqualTo("encoded-demo-password"));
    }

    private void configureContestRepositories() {
        when(categories.existsByNameIgnoreCase(anyString())).thenAnswer(invocation ->
                savedCategories.containsKey(normalize(invocation.getArgument(0))));
        when(categories.findByNameIgnoreCase(anyString())).thenAnswer(invocation ->
                Optional.ofNullable(savedCategories.get(normalize(invocation.getArgument(0)))));
        when(categories.save(any(Category.class))).thenAnswer(invocation -> {
            Category category = invocation.getArgument(0);
            savedCategories.put(normalize(category.getName()), category);
            return category;
        });
        when(contests.findByTitleIgnoreCase(anyString())).thenAnswer(invocation ->
                Optional.ofNullable(savedContests.get(normalize(invocation.getArgument(0)))));
        when(contests.save(any(Contest.class))).thenAnswer(invocation -> {
            Contest contest = invocation.getArgument(0);
            savedContests.put(normalize(contest.getTitle()), contest);
            return contest;
        });
    }

    private static String normalize(String value) {
        return value.toLowerCase(Locale.ROOT);
    }
}
