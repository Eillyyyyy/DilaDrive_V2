import 'dart:typed_data';
import '../models/api_models.dart';
import '../services/api_client.dart';

class TransportRepository {
  TransportRepository(this.api);
  final ApiClient api;

  Future<Json> get(String path, [Map<String, String>? query]) async =>
      object(await api.request('GET', path, query: query));
  Future<ApiPage> page(String path, [Map<String, String>? query]) async =>
      ApiPage(await get(path, query));
  Future<Json> send(String method, String path, [Json? body]) async =>
      object(await api.request(method, path, body: body));
  Future<Json> me() => get('/accounts/me');
  Future<void> register(Json data) async => api
      .request('POST', '/accounts/register', body: data, authenticated: false);
  Future<MobileSession> login(String email, String password) async {
    final result = object(await api.request('POST', '/auth/login',
        body: {'email': email, 'password': password}, authenticated: false));
    return MobileSession(
        result['accessToken'] as String, result['role'] as String);
  }

  Future<void> logout() async => api.request('POST', '/auth/logout');
  Future<Json> estimate(Json booking, {String? id}) => send('POST',
      id == null ? '/bookings/estimate' : '/bookings/$id/estimate', booking);
  Future<List<Json>> quotations(String booking) async => records(
      await api.request('GET', '/quotations', query: {'bookingId': booking}));
  Future<int> unread() async =>
      (await get('/notifications/unread-count'))['unreadCount'] as int;
  Future<void> read(String id) async => send('PUT', '/notifications/$id/read');
  Future<Uint8List> file(String route, {bool download = false}) =>
      api.bytes(route, download: download);
}
