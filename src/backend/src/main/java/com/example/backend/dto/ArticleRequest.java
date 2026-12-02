package com.example.backend.dto;

import java.util.List;

import com.example.backend.enums.ArticleStatus;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Tác giả lấy từ tài khoản đang đăng nhập nên không có trong request.
 * status bỏ trống = giữ nguyên (khi sửa) hoặc DRAFT (khi tạo).
 */
public class ArticleRequest {

    /** 700 KB ảnh sau khi mã hoá base64 (~4/3) cộng tiền tố data URL, giống ảnh đại diện */
    public static final int MAX_COVER_LENGTH = 1_000_000;

    @NotBlank(message = "Tiêu đề bài viết không được để trống")
    @Size(max = 255, message = "Tiêu đề bài viết tối đa 255 ký tự")
    private String title;

    @Size(max = 1000, message = "Tóm tắt tối đa 1000 ký tự")
    private String summary;

    @NotBlank(message = "Nội dung bài viết không được để trống")
    private String content;

    @Size(max = MAX_COVER_LENGTH, message = "Ảnh bìa phải nhỏ hơn hoặc bằng 700 KB")
    @Pattern(
            regexp = "^$|^https?://\\S+$|^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$",
            message = "Ảnh bìa phải là đường dẫn http(s) hoặc ảnh JPG, PNG, WebP")
    private String coverImage;

    @Size(max = 80, message = "Chuyên mục tối đa 80 ký tự")
    private String category;

    @Size(max = 10, message = "Tối đa 10 tag")
    private List<@Size(max = 40, message = "Mỗi tag tối đa 40 ký tự") String> tags;

    @Size(max = 30, message = "Thời gian đọc tối đa 30 ký tự")
    private String readTime;

    private Long contestId;

    private ArticleStatus status;

    public ArticleRequest() {
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getSummary() {
        return summary;
    }

    public void setSummary(String summary) {
        this.summary = summary;
    }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public String getCoverImage() {
        return coverImage;
    }

    public void setCoverImage(String coverImage) {
        this.coverImage = coverImage;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public List<String> getTags() {
        return tags;
    }

    public void setTags(List<String> tags) {
        this.tags = tags;
    }

    public String getReadTime() {
        return readTime;
    }

    public void setReadTime(String readTime) {
        this.readTime = readTime;
    }

    public Long getContestId() {
        return contestId;
    }

    public void setContestId(Long contestId) {
        this.contestId = contestId;
    }

    public ArticleStatus getStatus() {
        return status;
    }

    public void setStatus(ArticleStatus status) {
        this.status = status;
    }
}
