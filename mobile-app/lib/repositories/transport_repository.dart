import 'dart:typed_data';
import '../models/api_models.dart';
import '../models/private_image.dart';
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
  Future<Json> advanceTrip(String id, String status) =>
      send('PATCH', '/trips/$id/status', {'status': status});

  Future<Json> uploadTripProof(String id, PrivateImage image,
          {void Function(double)? onProgress}) =>
      api.image('PUT', '/trips/$id/proof', 'image', image.bytes,
          extension: image.extension, progress: onProgress);

  Future<Json> updateDriver({
    required String fullName,
    required String phone,
    Json? licence,
    PrivateImage? image,
  }) {
    final payload = {
      'fullName': fullName,
      'phone': phone,
      if (licence != null) 'driver': licence
    };
    if (image == null) return send('PATCH', '/accounts/me', payload);
    return api.image('PATCH', '/accounts/me', 'licenceImage', image.bytes,
        extension: image.extension, jsonPart: 'account', metadata: payload);
  }

  Future<List<Json>> recentBookings() async {
    final filters = {'to': dateOnly(malaysiaNow()), 'size': '5'};
    final first = await page('/bookings', filters);
    if (first.total <= 5) return first.items.reversed.toList();
    final lastIndex = (first.total - 1) ~/ 5;
    final last = await page('/bookings', {...filters, 'page': '$lastIndex'});
    final previous = last.items.length < 5
        ? (lastIndex == 1
                ? first
                : await page(
                    '/bookings', {...filters, 'page': '${lastIndex - 1}'}))
            .items
        : <Json>[];
    return [...last.items.reversed, ...previous.reversed].take(5).toList();
  }

  Future<Json> updateCustomer(
          {required String fullName, required String phone, Json? company}) =>
      send('PATCH', '/accounts/me', {
        'fullName': fullName,
        'phone': phone,
        if (company != null) 'customer': company,
      });
  Future<void> register({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required bool corporate,
    String companyName = '',
    String companyRegNo = '',
    String companyAddress = '',
    String contactPerson = '',
  }) async {
    await api
        .request('POST', '/accounts/register', authenticated: false, body: {
      'identity': {
        'fullName': fullName,
        'email': email,
        'phone': phone,
        'password': password,
      },
      'customer': {
        'type': corporate ? 'CORPORATE' : 'INDIVIDUAL',
        if (corporate) ...{
          'companyName': companyName,
          if (companyRegNo.isNotEmpty) 'companyRegNo': companyRegNo,
          'companyAddress': companyAddress,
          'contactPerson': contactPerson,
        },
      },
    });
  }

  Future<MobileSession> login(String email, String password) async {
    final result = object(await api.request('POST', '/auth/login',
        body: {'email': email, 'password': password}, authenticated: false));
    return MobileSession(
        result['accessToken'] as String, result['role'] as String);
  }

  Future<void> logout({String? deviceToken}) async =>
      api.request('POST', '/auth/logout',
          body: deviceToken == null ? null : {'deviceToken': deviceToken});
  Future<void> registerDevice(String token, {String? previousToken}) async =>
      send('PUT', '/notifications/device-token', {
        'token': token,
        'platform': 'ANDROID',
        if (previousToken != null && previousToken != token)
          'previousToken': previousToken,
      });
  Future<Json> estimate(Json booking, {String? id}) => send('POST',
      id == null ? '/bookings/estimate' : '/bookings/$id/estimate', booking);
  Future<List<Json>> quotations(String booking) async => records(
      await api.request('GET', '/quotations', query: {'bookingId': booking}));
  Future<List<Json>> actionableQuotations() async {
    final result = await page('/business-documents', {'type': 'QUOTATION'});
    final issued = result.items.where((quote) => quote['status'] == 'ISSUED');
    final checked = await Future.wait(issued.map((quote) async {
      try {
        final booking = await get('/bookings/${quote['bookingId']}');
        if (booking['status'] != 'PENDING' ||
            booking['estimatedFare'] != quote['amount']) {
          return null;
        }
        // The Home card shows the route and validity; validity is optional.
        Object? validUntil;
        try {
          final detail =
              await get('/business-documents/QUOTATION/${quote['id']}');
          validUntil = object(detail['document'])['validUntil'];
        } on ApiFailure {
          validUntil = null;
        }
        return {...quote, 'booking': booking, 'validUntil': validUntil};
      } on ApiFailure catch (failure) {
        if (failure.status == 404) return null;
        rethrow;
      }
    }));
    return checked.whereType<Json>().toList();
  }

  Future<int> unread() async =>
      (await get('/notifications/unread-count'))['unreadCount'] as int;
  Future<ApiPage> notifications(int number) =>
      page('/notifications', {'page': '$number'});
  Future<void> read(String id) async => send('PUT', '/notifications/$id/read');
  Future<Uint8List> file(String route, {bool download = false}) =>
      api.bytes(route, download: download);
}
