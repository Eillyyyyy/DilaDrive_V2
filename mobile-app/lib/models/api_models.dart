typedef Json = Map<String, dynamic>;

Json object(Object? value) =>
    value is Map ? Map<String, dynamic>.from(value) : {};
List<Json> records(Object? value) =>
    value is List ? value.map(object).toList() : [];
String text(Object? value, [String fallback = '—']) =>
    value == null || value.toString().isEmpty ? fallback : value.toString();
String money(Object? value) =>
    value is num ? 'RM ${value.toStringAsFixed(2)}' : '—';
String statusLabel(Object? value) => text(value)
    .replaceAll('_', ' ')
    .toLowerCase()
    .split(' ')
    .map((word) =>
        word.isEmpty ? word : '${word[0].toUpperCase()}${word.substring(1)}')
    .join(' ');

class ApiFailure implements Exception {
  const ApiFailure(this.status, this.message);
  final int status;
  final String message;
  @override
  String toString() => message;
}

class MobileSession {
  const MobileSession(this.token, this.role);
  final String token;
  final String role;
  bool get supported => role == 'CUSTOMER' || role == 'DRIVER';
  bool get customer => role == 'CUSTOMER';
}

class ApiPage {
  ApiPage(Json json)
      : items = records(json['items']),
        page = json['page'] as int? ?? 0,
        size = json['size'] as int? ?? 20,
        total = json['total'] as int? ?? 0;
  final List<Json> items;
  final int page;
  final int size;
  final int total;
  bool get hasNext => (page + 1) * size < total;
}

String? nextTripStatus(String status) => const {
      'ASSIGNED': 'ON_THE_WAY',
      'ON_THE_WAY': 'ARRIVED_PICKUP',
      'ARRIVED_PICKUP': 'PICKED_UP',
      'PICKED_UP': 'ARRIVED_DESTINATION',
      'ARRIVED_DESTINATION': 'COMPLETED',
    }[status];

DateTime malaysiaNow([DateTime? instant]) =>
    (instant ?? DateTime.now()).toUtc().add(const Duration(hours: 8));

String malaysiaDisplay(Object? stamp) {
  if (stamp == null) return '—';
  final date = DateTime.tryParse(stamp.toString());
  if (date == null) return stamp.toString();
  final local = malaysiaNow(date);
  return '${dateOnly(local)} · ${two(local.hour)}:${two(local.minute)} MYT';
}

String two(int value) => value.toString().padLeft(2, '0');
String dateOnly(DateTime date) =>
    '${date.year}-${two(date.month)}-${two(date.day)}';
String mytSlot(DateTime date, int minutes) =>
    '${dateOnly(date)}T${two(minutes ~/ 60)}:${two(minutes % 60)}:00';
List<int> pickupSlots(DateTime day, DateTime now) => [
      for (int minute = 0; minute < 1440; minute += 30)
        if (DateTime.parse('${mytSlot(day, minute)}Z').isAfter(now)) minute,
    ];
