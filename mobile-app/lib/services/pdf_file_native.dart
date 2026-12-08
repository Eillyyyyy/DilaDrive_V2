import 'dart:io';
import 'dart:typed_data';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import '../models/api_models.dart';

Future<void> openPdfFile(Uint8List bytes, String name,
    {required bool download}) async {
  final directory = download
      ? await getApplicationDocumentsDirectory()
      : await getTemporaryDirectory();
  final file = File('${directory.path}/$name');
  await file.writeAsBytes(bytes, flush: true);
  if (download) return;
  final result = await OpenFilex.open(file.path, type: 'application/pdf');
  if (result.type != ResultType.done) {
    throw const ApiFailure(0, 'No PDF viewer could open this document.');
  }
}
