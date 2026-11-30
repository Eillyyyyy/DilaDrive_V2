import 'dart:io';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import '../models/api_models.dart';
import '../repositories/transport_repository.dart';

class DocumentOpener {
  const DocumentOpener(this.repo);
  final TransportRepository repo;

  Future<void> pdf(String route, String id, {required bool download}) async {
    final bytes = await repo.file(route, download: download);
    if (bytes.length < 5 || String.fromCharCodes(bytes.take(5)) != '%PDF-') {
      throw const ApiFailure(0, 'The server did not send a PDF.');
    }
    final directory = download
        ? await getApplicationDocumentsDirectory()
        : await getTemporaryDirectory();
    final safe = id.replaceAll(RegExp('[^a-zA-Z0-9-]'), '');
    final file = File('${directory.path}/diladrive-$safe.pdf');
    await file.writeAsBytes(bytes, flush: true);
    final result = await OpenFilex.open(file.path, type: 'application/pdf');
    if (result.type != ResultType.done) {
      throw ApiFailure(
          0,
          download
              ? 'PDF saved in private app storage. No PDF viewer could open it.'
              : 'No PDF viewer could open this document.');
    }
  }
}
