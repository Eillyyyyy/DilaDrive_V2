package com.diladrive.storage;

import org.springframework.web.multipart.MultipartFile;

public interface PrivateFiles {
    String saveImage(MultipartFile upload);
    Image readImage(String key);
    String savePdf(MultipartFile upload);
    byte[] readPdf(String key);
    void removeAfterCommit(String key);

    record Image(byte[] content, String mediaType, String extension) {}
}
