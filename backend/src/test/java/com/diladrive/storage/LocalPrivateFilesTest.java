package com.diladrive.storage;

import com.diladrive.exception.FileProblem;

import java.nio.file.Files;
import java.nio.file.Path;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import static org.junit.jupiter.api.Assertions.*;

class LocalPrivateFilesTest {
    @TempDir Path directory;

    @Test
    void rejectsSpoofedUnsupportedOversizedAndTraversalInputs() throws Exception {
        var files = new LocalPrivateFiles(directory.toString(), 100);
        begin();
        try {
            assertThrows(FileProblem.class, () -> files.saveImage(upload("a.png", "image/png", new byte[]{1, 2})));
            assertThrows(FileProblem.class, () -> files.saveImage(upload("a.gif", "image/gif", new byte[]{1})));
            assertThrows(FileProblem.class, () -> files.saveImage(upload("a.png", "image/png", new byte[101])));
            assertThrows(FileProblem.class, () -> files.saveImage(upload("../file.png", "image/png", new byte[]{1})));
            assertThrows(FileProblem.class, () -> files.readImage("../secret.png"));
            finish(TransactionSynchronization.STATUS_ROLLED_BACK);
            try (var paths = Files.list(directory)) { assertEquals(0, paths.count()); }
        } finally {
            clear();
        }
    }

    @Test
    void rollbackKeepsOldFileAndCommitRemovesIt() throws Exception {
        var files = new LocalPrivateFiles(directory.toString(), 4096);
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(3, 3, BufferedImage.TYPE_INT_RGB), "png", bytes);
        var image = upload("a.png", "image/png", bytes.toByteArray());
        try {
            begin();
            var old = files.saveImage(image);
            finish(TransactionSynchronization.STATUS_COMMITTED);
            assertEquals("image/png", files.readImage(old).mediaType());

            begin();
            var rolledBack = files.saveImage(image);
            files.removeAfterCommit(old);
            finish(TransactionSynchronization.STATUS_ROLLED_BACK);
            assertThrows(FileProblem.class, () -> files.readImage(rolledBack));
            assertNotNull(files.readImage(old));

            begin();
            var replacement = files.saveImage(image);
            files.removeAfterCommit(old);
            finish(TransactionSynchronization.STATUS_COMMITTED);
            assertThrows(FileProblem.class, () -> files.readImage(old));
            assertNotNull(files.readImage(replacement));
        } finally {
            clear();
        }
    }

    @Test
    void acceptsJpegAndRejectsJpegDisguisedAsPng() throws Exception {
        var files = new LocalPrivateFiles(directory.toString(), 4096);
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(4, 4, BufferedImage.TYPE_INT_RGB), "jpg", bytes);
        begin();
        try {
            assertThrows(FileProblem.class,
                    () -> files.saveImage(upload("a.png", "image/png", bytes.toByteArray())));
            String key = files.saveImage(upload("a.jpeg", "image/jpeg", bytes.toByteArray()));
            finish(TransactionSynchronization.STATUS_COMMITTED);
            assertEquals("image/jpeg", files.readImage(key).mediaType());
        } finally {
            clear();
        }
    }

    private static MockMultipartFile upload(String name, String mime, byte[] content) {
        return new MockMultipartFile("image", name, mime, content);
    }

    private static void begin() {
        TransactionSynchronizationManager.initSynchronization();
        TransactionSynchronizationManager.setActualTransactionActive(true);
    }

    private static void finish(int status) {
        for (var callback : TransactionSynchronizationManager.getSynchronizations()) {
            if (status == TransactionSynchronization.STATUS_COMMITTED) callback.afterCommit();
            callback.afterCompletion(status);
        }
        clear();
    }

    private static void clear() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
        TransactionSynchronizationManager.setActualTransactionActive(false);
    }
}
