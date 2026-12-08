import '../models/api_models.dart';
import '../repositories/transport_repository.dart';
import 'pdf_file_native.dart' if (dart.library.js_interop) 'pdf_file_web.dart';

class DocumentOpener {
  const DocumentOpener(this.repo);
  final TransportRepository repo;

  Future<void> pdf(String route, String reference,
      {required bool download}) async {
    final bytes = await repo.api
        .bytes(route, download: download, contentType: 'application/pdf');
    if (bytes.length < 5 || String.fromCharCodes(bytes.take(5)) != '%PDF-') {
      throw const ApiFailure(0, 'The server did not send a PDF.');
    }
    final safe = reference.replaceAll(RegExp('[^a-zA-Z0-9_-]'), '_');
    await openPdfFile(bytes, '$safe.pdf', download: download);
  }
}
