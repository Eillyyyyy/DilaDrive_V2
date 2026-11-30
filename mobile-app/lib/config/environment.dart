abstract final class Environment {
  static const apiBase = String.fromEnvironment('API_BASE_URL',
      defaultValue: 'http://10.0.2.2:8080/api');
  static const mapTileUrl = String.fromEnvironment('MAP_TILE_URL');
  static const mapAttribution = String.fromEnvironment('MAP_ATTRIBUTION');
  static const placeSearch = bool.fromEnvironment('ENABLE_DEVICE_GEOCODING');
}
