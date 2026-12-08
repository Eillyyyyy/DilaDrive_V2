typedef Json = Map<String, dynamic>;

Json object(Object? value) =>
    value is Map ? Map<String, dynamic>.from(value) : {};
List<Json> records(Object? value) =>
    value is List ? value.map(object).toList() : [];
String text(Object? value, [String fallback = '—']) =>
    value == null || value.toString().isEmpty ? fallback : value.toString();
String quotationNumberOf(Json document) =>
    text(document['number'], text(document['reference']));
String bookingReferenceOf(Json record, [String fallback = '—']) =>
    text(record['reference'] ?? record['bookingReference'], fallback);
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

const _weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const _months = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
];

DateTime? _myt(Object? stamp) {
  final date = stamp is DateTime ? stamp : DateTime.tryParse('${stamp ?? ''}');
  return date == null ? null : malaysiaNow(date);
}

/// `Tue, 1 Dec · 09:00` in Malaysia time, as on the handoff cards.
String shortWhen(Object? stamp) {
  final d = _myt(stamp);
  if (d == null) return text(stamp);
  return '${_weekdays[d.weekday - 1]}, ${d.day} ${_months[d.month - 1]} · '
      '${two(d.hour)}:${two(d.minute)}';
}

/// `7 Dec 2026` in Malaysia time.
String longDate(Object? stamp) {
  final d = _myt(stamp);
  if (d == null) return text(stamp);
  return '${d.day} ${_months[d.month - 1]} ${d.year}';
}

/// `Mon, 30 Nov 2026` for a Malaysia-time calendar day.
String dayHeading(DateTime mytDay) =>
    '${_weekdays[mytDay.weekday - 1]}, ${mytDay.day} '
    '${_months[mytDay.month - 1]} ${mytDay.year}';

/// `09:00` in Malaysia time.
String clockTime(Object? stamp) {
  final d = _myt(stamp);
  return d == null ? text(stamp) : '${two(d.hour)}:${two(d.minute)}';
}

/// Short place name: the first part of a saved address.
String placeName(Object? address) {
  final value = text(address);
  final first = value.split(',').first.trim();
  return first.isEmpty ? value : first;
}

/// Greeting for the Malaysia-time hour.
String greeting([DateTime? now]) {
  final hour = malaysiaNow(now).hour;
  return hour < 12
      ? 'Good morning'
      : hour < 18
          ? 'Good afternoon'
          : 'Good evening';
}

/// Button label for moving a trip to [next], the only allowed next status.
String tripActionLabel(String? next) => switch (next) {
      'ON_THE_WAY' => 'Start Trip',
      'ARRIVED_PICKUP' => 'Arrived at Pickup',
      'PICKED_UP' => 'Passenger Picked Up',
      'ARRIVED_DESTINATION' => 'Arrived at Destination',
      'COMPLETED' => 'Complete Trip',
      _ => '',
    };

/// Milestone name for a trip status, as in the trip timeline.
String tripStepLabel(Object? status) => switch (status) {
      'ASSIGNED' => 'Assigned',
      'ON_THE_WAY' => 'On The Way',
      'ARRIVED_PICKUP' => 'Arrived at Pickup',
      'PICKED_UP' => 'Passenger Picked Up',
      'ARRIVED_DESTINATION' => 'Arrived at Destination',
      'COMPLETED' => 'Completed',
      _ => statusLabel(status),
    };

/// `Proton Persona · VKL 4821` from a trip's vehicle.
String? vehicleLine(Object? vehicle) {
  final v = object(vehicle);
  final model = [v['brand'], v['model']].whereType<String>().join(' ');
  final parts = [if (model.isNotEmpty) model, v['registrationNumber']]
      .whereType<String>()
      .toList();
  return parts.isEmpty ? null : parts.join(' · ');
}

/// `2 large` style luggage items, skipping zero counts.
List<String> luggageItems(Object? luggage) => [
      for (final entry in object(luggage).entries)
        if (entry.value is num && entry.value != 0)
          '${entry.value} ${entry.key}'
    ];

const _monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

/// `November 2026` in Malaysia time, for history month groups.
String monthHeading(Object? stamp) {
  final d = _myt(stamp);
  return d == null ? text(stamp) : '${_monthNames[d.month - 1]} ${d.year}';
}

/// `30 Nov` in Malaysia time.
String dayMonth(Object? stamp) {
  final d = _myt(stamp);
  return d == null ? text(stamp) : '${d.day} ${_months[d.month - 1]}';
}

/// Whether [stamp] falls on today's Malaysia-time date.
bool isMytToday(Object? stamp) {
  final d = _myt(stamp);
  final now = malaysiaNow();
  return d != null &&
      d.year == now.year &&
      d.month == now.month &&
      d.day == now.day;
}

/// The part of a saved address after the place name.
String placeDetail(Object? address) {
  final value = text(address, '');
  final comma = value.indexOf(',');
  return comma < 0 ? '' : value.substring(comma + 1).trim();
}
