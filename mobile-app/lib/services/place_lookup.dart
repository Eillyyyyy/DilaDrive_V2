import '../models/api_models.dart';
import '../repositories/transport_repository.dart';

bool validCoordinates(Json location) {
  final lat = location['latitude'];
  final lng = location['longitude'];
  return lat is num &&
      lat.isFinite &&
      lat.abs() <= 90 &&
      lng is num &&
      lng.isFinite &&
      lng.abs() <= 180;
}

bool validBookingLocation(Json location) =>
    text(location['address'], '').trim().isNotEmpty &&
    validCoordinates(location);

class PlaceLookup {
  const PlaceLookup([this.repository]);
  final TransportRepository? repository;

  bool get available => repository != null;

  TransportRepository get _api =>
      repository ??
      (throw const ApiFailure(0, 'Location services are unavailable.'));

  Future<Json> locate(double lat, double lng) =>
      _api.send('POST', '/locations/reverse', {
        'latitude': double.parse(lat.toStringAsFixed(6)),
        'longitude': double.parse(lng.toStringAsFixed(6)),
      });

  Future<List<Json>> search(String query) async =>
      records(await _api.api.request(
        'GET',
        '/locations/autocomplete',
        query: {'text': query},
      ));

  Future<Json?> preview(Json pickup, Json dropoff) async {
    Json point(Json place) => {
          'latitude': place['latitude'],
          'longitude': place['longitude'],
        };
    return _api.send('POST', '/locations/route', {
      'pickup': point(pickup),
      'dropoff': point(dropoff),
    });
  }
}
