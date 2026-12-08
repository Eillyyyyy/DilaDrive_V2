import 'package:flutter/foundation.dart';

abstract final class Environment {
  static const _configuredBase = String.fromEnvironment('API_BASE_URL');
  static String? get apiBase {
    if (_configuredBase.isNotEmpty) return _configuredBase;
    if (!kDebugMode) return null;
    return !kIsWeb && defaultTargetPlatform == TargetPlatform.android
        ? 'http://10.0.2.2:8080/api'
        : 'http://localhost:8080/api';
  }

  static const mapTileUrl = String.fromEnvironment('MAP_TILE_URL');
  static const mapAttribution = String.fromEnvironment('MAP_ATTRIBUTION');
}
