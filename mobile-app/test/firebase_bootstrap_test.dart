import 'package:diladrive_v2/services/firebase_bootstrap.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  tearDown(() => debugDefaultTargetPlatformOverride = null);

  test('Firebase is skipped on platforms without a configuration', () async {
    debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
    expect(FirebaseBootstrap.isSupported, isFalse);
    await FirebaseBootstrap.initialize();
    expect(FirebaseBootstrap.isReady, isFalse);
  });

  test('Android startup survives a missing Firebase platform', () async {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    expect(FirebaseBootstrap.isSupported, isTrue);
    // No native Firebase in the test host: initialize must not throw.
    await FirebaseBootstrap.initialize();
    expect(FirebaseBootstrap.isReady, isFalse);
  });
}
