package com.diladrive.storage;

import com.diladrive.exception.FileProblem;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;

import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

@Component
class LocalPrivateFiles implements PrivateFiles {
    private static final Pattern KEY = Pattern.compile("[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\\.(png|jpg|pdf)");
    private static final int PDF_LIMIT = 5_242_880;
    private final Path root;
    private final int limit;

    LocalPrivateFiles(@Value("${diladrive.files.root}") String root, @Value("${diladrive.files.max-bytes}") int limit) {
        if (limit < 1 || limit > 10_000_000) throw new IllegalArgumentException("Private image limit must be 1–10000000 bytes");
        this.root = Path.of(root).toAbsolutePath().normalize();
        this.limit = limit;
    }

    @Override
    public String saveImage(MultipartFile upload) {
        requireTransaction();
        if (upload == null || upload.isEmpty()) throw invalid();
        if (upload.getSize() > limit) throw oversized();
        var name = upload.getOriginalFilename();
        if (name == null || name.indexOf('/') >= 0 || name.indexOf('\\') >= 0) throw invalid();
        String lower = name.toLowerCase(Locale.ROOT);
        String extension;
        if (lower.endsWith(".png") && "image/png".equalsIgnoreCase(upload.getContentType())) extension = "png";
        else if ((lower.endsWith(".jpeg") || lower.endsWith(".jpg"))
                && "image/jpeg".equalsIgnoreCase(upload.getContentType())) extension = "jpg";
        else throw invalid();

        byte[] bytes;
        try (var input = upload.getInputStream()) {
            bytes = input.readNBytes(limit + 1);
        } catch (IOException exception) {
            throw invalid();
        }
        if (bytes.length > limit) throw oversized();
        return write(encode(decode(bytes, extension), extension), extension);
    }

    @Override
    public String savePdf(MultipartFile upload) {
        requireTransaction();
        if (upload == null || upload.isEmpty() || !"application/pdf".equalsIgnoreCase(upload.getContentType())) {
            throw PdfUploadValidation.invalid();
        }
        if (upload.getSize() > PDF_LIMIT) throw new FileProblem("PDF exceeds 5 MiB", FileProblem.Kind.TOO_LARGE);
        try (var stream = upload.getInputStream()) {
            byte[] bytes = stream.readNBytes(PDF_LIMIT + 1);
            if (bytes.length > PDF_LIMIT) throw new FileProblem("PDF exceeds 5 MiB", FileProblem.Kind.TOO_LARGE);
            PdfUploadValidation.validate(bytes);
            return write(bytes, "pdf");
        } catch (IOException exception) {
            throw PdfUploadValidation.invalid();
        }
    }

    @Override
    public byte[] readPdf(String key) {
        if (key == null || !key.endsWith(".pdf")) throw missing();
        return read(key, PDF_LIMIT);
    }

    private String write(byte[] bytes, String extension) {
        String key = UUID.randomUUID() + "." + extension;
        Path file = root.resolve(key);
        try {
            Files.createDirectories(root);
            if (!root.toRealPath().equals(root)) throw new IOException("Private root must not be a symlink");
            try (var channel = Files.newOutputStream(file, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE)) {
                try {
                    channel.write(bytes);
                } catch (IOException exception) {
                    clean(file);
                    throw exception;
                }
            }
        } catch (IOException exception) {
            throw new IllegalStateException("Private document could not be stored", exception);
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_ROLLED_BACK) clean(file);
            }
        });
        return key;
    }

    private BufferedImage decode(byte[] bytes, String extension) {
        try (var input = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            var readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw invalid();
            var reader = readers.next();
            try {
                reader.setInput(input, true, true);
                String format = reader.getFormatName();
                if (!(extension.equals("png") ? format.equalsIgnoreCase("png") : format.equalsIgnoreCase("jpeg"))
                        || (long) reader.getWidth(0) * reader.getHeight(0) > 12_000_000) throw invalid();
                var image = reader.read(0);
                if (image == null) throw invalid();
                return image;
            } finally {
                reader.dispose();
            }
        } catch (IOException | IllegalArgumentException exception) {
            throw invalid();
        }
    }

    private byte[] encode(BufferedImage image, String extension) {
        var output = new ByteArrayOutputStream();
        try {
            if (!ImageIO.write(image, extension, output)) throw invalid();
            if (output.size() > limit) throw oversized();
            return output.toByteArray();
        } catch (IOException exception) {
            throw invalid();
        }
    }

    @Override
    public Image readImage(String key) {
        if (key == null || !(key.endsWith(".png") || key.endsWith(".jpg"))) throw missing();
        byte[] bytes = read(key, limit);
        boolean png = key.endsWith(".png");
        try {
            decode(bytes, png ? "png" : "jpg");
        } catch (FileProblem exception) {
            throw missing();
        }
        return new Image(bytes, png ? "image/png" : "image/jpeg", png ? "png" : "jpg");
    }

    private byte[] read(String key, int byteLimit) {
        Path file = resolve(key);
        try {
            if (!root.toRealPath().equals(root) || !Files.isRegularFile(file, LinkOption.NOFOLLOW_LINKS)) throw missing();
            try (var input = Files.newInputStream(file, LinkOption.NOFOLLOW_LINKS)) {
                byte[] bytes = input.readNBytes(byteLimit + 1);
                if (bytes.length == 0 || bytes.length > byteLimit) throw missing();
                return bytes;
            }
        } catch (IOException | FileProblem exception) {
            throw missing();
        }
    }

    @Override
    public void removeAfterCommit(String key) {
        requireTransaction();
        if (key == null || !KEY.matcher(key).matches()) return;
        Path file = resolve(key);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                clean(file);
            }
        });
    }

    private Path resolve(String key) {
        if (key == null || !KEY.matcher(key).matches()) throw missing();
        return root.resolve(key);
    }

    private void clean(Path file) {
        try {
            if (root.toRealPath().equals(root)) Files.deleteIfExists(file);
        } catch (IOException exception) {
            LoggerFactory.getLogger(LocalPrivateFiles.class).warn("Could not clean up a private file");
        }
    }

    private static void requireTransaction() {
        if (!TransactionSynchronizationManager.isActualTransactionActive()
                || !TransactionSynchronizationManager.isSynchronizationActive()) {
            throw new IllegalStateException("Private writes require an active database transaction");
        }
    }

    private static FileProblem invalid() {
        return new FileProblem("Supply a valid JPEG or PNG", FileProblem.Kind.INVALID);
    }

    private static FileProblem missing() {
        return new FileProblem("Private document not found", FileProblem.Kind.MISSING);
    }

    private static FileProblem oversized() {
        return new FileProblem("Private image exceeds the configured size limit", FileProblem.Kind.TOO_LARGE);
    }
}
