package com.example.backend.storage;

public interface ImageStorage {
    record Asset(String url, String publicId) {}

    record StoredImage(byte[] content, String contentType) {}

    Asset upload(byte[] content);

    Asset uploadPrivate(byte[] content);

    StoredImage readPrivate(String publicId);

    void delete(String publicId);
}
