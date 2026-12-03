package com.example.backend.storage;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.*;

@Component
@Profile("tv3")
public class TransactionalImages {
    private final ImageStorage storage;

    public TransactionalImages(ImageStorage storage) {
        this.storage = storage;
    }

    /**
     * Yêu cầu transaction đang hoạt động; upload thường rồi đăng ký thu hồi ảnh mới nếu DB rollback.
     */
    public ImageStorage.Asset upload(byte[] bytes) {
        requireTransaction();
        return register(storage.upload(bytes));
    }

    /**
     * Tương tự upload nhưng dùng provider private; áp dụng cho scan và bằng chứng mới của P01.
     */
    public ImageStorage.Asset uploadPrivate(byte[] bytes) {
        requireTransaction();
        return register(storage.uploadPrivate(bytes));
    }

    /**
     * Đăng ký callback cho asset vừa upload: ROLLED_BACK thì xóa mới, COMMITTED thì giữ.
     * UNKNOWN không được suy thành rollback vì DB có thể đã commit; giữ ảnh và log để đối soát.
     */
    private ImageStorage.Asset register(ImageStorage.Asset asset) {
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCompletion(int status) {
                        if (status == STATUS_ROLLED_BACK) cleanup(asset.publicId());
                        else if (status == STATUS_UNKNOWN)
                            org.slf4j.LoggerFactory.getLogger(getClass())
                                    .warn(
                                            "Cloud reconciliation required (unknown transaction"
                                                    + " outcome): {}",
                                            asset.publicId());
                    }
                });
        return asset;
    }

    /**
     * id là ảnh cũ cần thu hồi. Chỉ xóa sau commit DB; rollback không chạy callback xóa cũ. null nghĩa là
     * chưa có ảnh để xóa.
     */
    public void deleteAfterCommit(String id) {
        if (id == null) return;
        requireTransaction();
        TransactionSynchronizationManager.registerSynchronization(
                new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        cleanup(id);
                    }
                });
    }

    private void requireTransaction() {
        if (!TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("Cloud operation requires an active transaction");
    }

    /**
     * Cleanup là thao tác bù ngoài transaction DB; lỗi được log để retry/đối soát, không giả định cloud và
     * MySQL có chung transaction.
     */
    private void cleanup(String id) {
        try {
            storage.delete(id);
        } catch (RuntimeException e) {
            org.slf4j.LoggerFactory.getLogger(getClass())
                    .error("Cloud cleanup requires retry: {}", id);
        }
    }
}
