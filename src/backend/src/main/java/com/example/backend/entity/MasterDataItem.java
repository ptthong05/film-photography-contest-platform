package com.example.backend.entity;

import jakarta.persistence.*;

@Entity
@Table(
        name = "film_master_data",
        uniqueConstraints =
                @UniqueConstraint(
                        name = "uq_master_data_name",
                        columnNames = {"type", "scope", "normalized_name"}))
public class MasterDataItem extends BaseEntity {
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private com.example.backend.enums.MasterDataType type;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false, length = 120)
    private String normalizedName;

    @Column(nullable = false, length = 36)
    private String scope;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "brand_id")
    private MasterDataItem brand;

    @Column(nullable = false)
    private boolean active;

    public com.example.backend.enums.MasterDataType getType() {
        return type;
    }

    public void setType(com.example.backend.enums.MasterDataType v) {
        type = v;
    }

    public String getName() {
        return name;
    }

    public void setName(String v) {
        name = v;
    }

    public String getNormalizedName() {
        return normalizedName;
    }

    public void setNormalizedName(String v) {
        normalizedName = v;
    }

    public String getScope() {
        return scope;
    }

    public void setScope(String v) {
        scope = v;
    }

    public MasterDataItem getBrand() {
        return brand;
    }

    public void setBrand(MasterDataItem v) {
        brand = v;
    }

    public boolean getActive() {
        return active;
    }

    public void setActive(boolean v) {
        active = v;
    }
}
