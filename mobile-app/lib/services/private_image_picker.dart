import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import '../models/api_models.dart';
import '../models/private_image.dart';

class PrivateImagePicker {
  const PrivateImagePicker();

  Future<PrivateImage?> pick(ImageSource source) async {
    try {
      final file = await ImagePicker().pickImage(source: source);
      if (file == null) return null;
      const limit =
          int.fromEnvironment('PRIVATE_IMAGE_MAX_BYTES', defaultValue: 5242880);
      if (await file.length() > limit) {
        throw const ApiFailure(
            0, 'The image exceeds the configured size limit.');
      }
      final bytes = await file.readAsBytes();
      const png = [137, 80, 78, 71, 13, 10, 26, 10];
      final isPng = bytes.length >= png.length &&
          List.generate(png.length, (i) => bytes[i] == png[i])
              .every((match) => match);
      final isJpeg = bytes.length >= 3 &&
          bytes[0] == 255 &&
          bytes[1] == 216 &&
          bytes[2] == 255;
      if (!isPng && !isJpeg) {
        throw const ApiFailure(0, 'Choose a JPEG or PNG image.');
      }
      return PrivateImage(bytes, isPng ? 'png' : 'jpg');
    } on PlatformException {
      throw const ApiFailure(0,
          'Image selection is unavailable. Check camera or photo permissions and try again.');
    }
  }
}
