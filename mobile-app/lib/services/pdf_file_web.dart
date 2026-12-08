import 'dart:async';
import 'dart:js_interop';
import 'dart:typed_data';
import 'package:web/web.dart' as web;

Future<void> openPdfFile(Uint8List bytes, String name,
    {required bool download}) async {
  final file = web.Blob(
      <JSAny>[bytes.toJS].toJS, web.BlobPropertyBag(type: 'application/pdf'));
  final url = web.URL.createObjectURL(file);
  final link = web.HTMLAnchorElement()..href = url;
  if (download) {
    link.download = name;
  } else {
    link.target = '_blank';
    link.rel = 'noopener';
  }
  web.document.body?.append(link);
  link.click();
  link.remove();
  Timer(const Duration(minutes: 1), () => web.URL.revokeObjectURL(url));
}
