package com.example.backend.dto;

import com.example.backend.entity.MasterDataItem;
import com.example.backend.enums.MasterDataType;

public record MasterDataResponse(
        String id, MasterDataType type, String name, String brandId, boolean active) {
    public static MasterDataResponse from(MasterDataItem i) {
        return new MasterDataResponse(
                i.getId(),
                i.getType(),
                i.getName(),
                i.getBrand() == null ? null : i.getBrand().getId(),
                i.getActive());
    }
}
