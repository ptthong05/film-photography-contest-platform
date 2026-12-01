package com.example.backend.repository;

import com.example.backend.entity.MasterDataItem;
import com.example.backend.enums.MasterDataType;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

import java.util.*;

public interface MasterDataRepository extends JpaRepository<MasterDataItem, String> {
    Optional<MasterDataItem> findByTypeAndScopeAndNormalizedName(MasterDataType type, String scope, String normalizedName);

    List<MasterDataItem> findByTypeOrderByNameAsc(MasterDataType type);

    boolean existsByTypeAndScopeAndNormalizedNameAndIdNot(
            MasterDataType type, String scope, String name, String id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select i from MasterDataItem i where i.id=:id")
    Optional<MasterDataItem> lockById(@Param("id") String id);
}
