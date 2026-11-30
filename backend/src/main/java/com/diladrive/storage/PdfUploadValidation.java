package com.diladrive.storage;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Set;

import com.diladrive.exception.FileProblem;
import org.apache.pdfbox.cos.*;
import org.apache.pdfbox.io.RandomAccessReadBuffer;
import org.apache.pdfbox.pdfparser.PDFParser;

final class PdfUploadValidation {
    private static final Set<String> BLOCKED = Set.of("OpenAction", "AA", "A", "JS", "JavaScript",
            "Launch", "EmbeddedFiles", "EmbeddedFile", "EF", "AF", "Filespec", "Collection",
            "AcroForm", "XFA", "Annots", "RichMedia", "Movie", "Sound", "Screen", "3D",
            "SubmitForm", "ImportData", "GoToR", "GoToE", "Rendition", "URI");

    private PdfUploadValidation() {}

    static void validate(byte[] bytes) {
        if (bytes.length < 8 || !new String(bytes, 0, 5, StandardCharsets.US_ASCII).equals("%PDF-")) {
            throw invalid();
        }
        try (var input = new RandomAccessReadBuffer(bytes);
             var document = new PDFParser(input).parse(false)) {
            if (document.isEncrypted()) throw invalid();
            var cos = document.getDocument();
            if (cos.getXrefTable().size() > 15_000) throw invalid();
            inspect(cos.getTrailer());
            if (document.getNumberOfPages() < 1 || document.getNumberOfPages() > 50) throw invalid();
        } catch (IOException | RuntimeException | StackOverflowError failure) {
            throw invalid();
        }
    }

    private static void inspect(COSBase root) {
        var seen = Collections.newSetFromMap(new IdentityHashMap<COSBase, Boolean>());
        var pending = new ArrayDeque<COSBase>();
        pending.push(root);
        while (!pending.isEmpty()) {
            var item = pending.pop();
            if (!seen.add(item)) continue;
            if (seen.size() + pending.size() > 50_000) throw invalid();
            switch (item) {
                case COSObject object -> {
                    var target = object.getObject();
                    if (target != null) pending.push(target);
                }
                case COSDictionary dictionary -> {
                    for (var entry : dictionary.entrySet()) {
                        var key = entry.getKey().getName();
                        var value = entry.getValue();
                        if (BLOCKED.contains(key) || (key.equals("F") && dictionary instanceof COSStream)) {
                            throw invalid();
                        }
                        if (value != null) pending.push(value);
                    }
                }
                case COSArray array -> {
                    for (var value : array) if (value != null) pending.push(value);
                }
                case COSName name -> {
                    if (BLOCKED.contains(name.getName())) throw invalid();
                }
                default -> { }
            }
        }
    }

    static FileProblem invalid() {
        return new FileProblem("Supply a valid static PDF without actions, forms, annotations or attachments",
                FileProblem.Kind.INVALID);
    }
}
