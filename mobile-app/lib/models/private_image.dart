import 'dart:typed_data';

class PrivateImage {
  const PrivateImage(this.bytes, this.extension);
  final Uint8List bytes;
  final String extension;
}
