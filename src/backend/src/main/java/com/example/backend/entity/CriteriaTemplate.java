package com.example.backend.entity;

import com.example.backend.entity.embedded.TemplateCriterion;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.util.ArrayList;
import java.util.List;

/**
 * Bộ tiêu chí chấm mẫu do quản trị viên (TV5) quản lý; ban tổ chức áp vào cuộc thi rồi chỉnh tiếp.
 * Bộ mặc định đặc thù ảnh phim (defaultTemplate = true) được tạo khi khởi động và không xóa được.
 */
@Entity
@Table(name = "criteria_templates",
        uniqueConstraints = @UniqueConstraint(name = "uk_criteria_template_name", columnNames = "name"))
public class CriteriaTemplate extends BaseEntity {

    @Column(nullable = false, length = 120)
    private String name;

    @Column(length = 500)
    private String description;

    @Column(nullable = false)
    private boolean defaultTemplate;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "criteria_template_items", joinColumns = @JoinColumn(name = "template_id"))
    @OrderBy("displayOrder ASC")
    private List<TemplateCriterion> criteria = new ArrayList<>();

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public boolean isDefaultTemplate() { return defaultTemplate; }
    public void setDefaultTemplate(boolean defaultTemplate) { this.defaultTemplate = defaultTemplate; }
    public List<TemplateCriterion> getCriteria() { return criteria; }
    public void setCriteria(List<TemplateCriterion> criteria) { this.criteria = criteria; }
}
