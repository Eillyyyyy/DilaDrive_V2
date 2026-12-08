import 'dart:ui' show Size;

import 'package:diladrive_v2/views/customer/documents.dart';
import 'package:flutter_test/flutter_test.dart';

import 'bookings_screens_test.dart' show listed;
import 'fixtures.dart';
import 'harness.dart';

void main() {
  setUpAll(loadFonts);

  testWidgets('Customer Quotation', (tester) async {
    final api = FixtureApi({
      '/quotations/q1': (_) => {
            'id': 'q1',
            'bookingId': 'b3',
            'number': 'QT-2026-0004',
            'revision': 1,
            'status': 'ISSUED',
            'amount': 692.87,
            'validUntil':
                iso(myt(mytToday.add(const Duration(days: 2)), 23, 59)),
            'terms': 'Toll, parking and extra hours are charged as incurred.',
            'issuedAt': iso(myt(mytToday, 8)),
          },
      '/bookings/b3': (_) => {
            ...listed(
              'b3',
              'BK-2026-0016',
              'PENDING',
              'Shah Alam City Centre, Selangor',
              'Jonker Street, Melaka',
              5,
              9,
              '14-Seater Van',
            ),
            'distanceKm': 164.97,
            'rateSnapshot': 4.2,
            'estimatedFare': 692.87,
            'quotationRequired': true,
          },
    });
    await mountPushed(tester, QuotationDetail(api.repository(), 'q1'));
    expect(find.text('Issued'), findsOneWidget);
    expect(find.text('Base fare (164.97 km × RM 4.20)'), findsOneWidget);
    expect(find.text('Approve quotation'), findsOneWidget);
    expect(find.text('Reject'), findsOneWidget);
    await shot(tester, 'Customer Quotation');
  });

  testWidgets('Quotation fits a compact phone and shows both references', (
    tester,
  ) async {
    final api = FixtureApi({
      '/quotations/q1': (_) => {
            'id': 'q1',
            'bookingId': 'b3',
            'number': 'QT-2026-0004',
            'revision': 1,
            'status': 'ISSUED',
            'amount': 692.87,
            'validUntil':
                iso(myt(mytToday.add(const Duration(days: 2)), 23, 59)),
            'terms': 'Toll, parking and extra hours are charged as incurred.',
            'issuedAt': iso(myt(mytToday, 8)),
          },
      '/bookings/b3': (_) => {
            ...listed(
              'b3',
              'BK-2026-0016',
              'PENDING',
              'Shah Alam City Centre, Selangor',
              'Jonker Street, Melaka',
              5,
              9,
              '14-Seater Van',
            ),
            'distanceKm': 164.97,
            'rateSnapshot': 4.2,
            'estimatedFare': 692.87,
            'quotationRequired': true,
          },
    });

    await mountPushed(
      tester,
      QuotationDetail(api.repository(), 'q1'),
      size: const Size(320, 640),
    );

    expect(find.text('QT-2026-0004'), findsOneWidget);
    expect(find.text('for BK-2026-0016'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Legacy quotation and booking references fit a compact phone', (
    tester,
  ) async {
    const number = 'QUO-09f89be7-a791-45a0-9cce-532293814e28';
    const reference = 'BK-28d028da-6931-40d4-8d08-e51632301588';
    final api = FixtureApi({
      '/quotations/q1': (_) => {
            'id': 'q1',
            'bookingId': 'b3',
            'number': number,
            'status': 'ISSUED',
            'amount': 692.87,
            'validUntil':
                iso(myt(mytToday.add(const Duration(days: 2)), 23, 59)),
          },
      '/bookings/b3': (_) => {
            ...listed(
              'b3',
              reference,
              'PENDING',
              'Kampus UiTM Cawangan Melaka Kampus Jasin, Merlimau, Melaka',
              'Kuala Lumpur International Airport Terminal 2, Sepang, Selangor',
              5,
              9,
              '14-Seater Van',
            ),
            'estimatedFare': 692.87,
          },
    });
    await mountPushed(tester, QuotationDetail(api.repository(), 'q1'),
        size: const Size(320, 640));
    expect(find.byTooltip(number), findsOneWidget);
    expect(find.byTooltip('for $reference'), findsOneWidget);
    await shot(tester, 'Legacy quotation at 320 dp');
    await tester.scrollUntilVisible(find.text('Preview PDF'), 100);
    expect(find.byTooltip('Quotation $number'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await shot(tester, 'Legacy quotation PDF actions');
  });

  testWidgets('Customer Invoice and documents', (tester) async {
    final api = FixtureApi({
      '/business-documents/INVOICE/i1': (_) => {
            'type': 'INVOICE',
            'document': {
              'id': 'i1',
              'tripId': 't1',
              'bookingId': 'b1',
              'number': 'INV-2026-0001',
              'amount': 145.8,
              'issuedAt': iso(myt(mytToday, 12)),
              'snapshot': {
                'company': 'Fadilah Transportation',
                'companyDetails': 'Sample company details',
                'bookingReference': 'BK-2026-0001',
                'pickup': 'Suria KLCC, Kuala Lumpur City Centre',
                'dropoff': 'KLIA T1, Sepang, Selangor',
                'serviceTime': '2026-11-10T06:00',
                'vehicleCategory': 'Sedan',
                'baseFare': 119.2,
                'tollFee': 18.6,
                'parkingFee': 8,
                'extraMinutes': 0,
                'extraCharge': 0,
                'finalFare': 145.8,
              },
            },
          },
      '/bookings/b1': (_) => {
            ...listed(
              'b1',
              'BK-2026-0001',
              'COMPLETED',
              'Suria KLCC',
              'KLIA T1',
              -28,
              6,
              'Sedan',
            ),
            'distanceKm': 59.6,
            'rateSnapshot': 2,
          },
    });
    await mountPushed(
      tester,
      DocumentDetail(api.repository(), 'INVOICE', 'i1'),
    );
    expect(find.text('Completed'), findsOneWidget);
    expect(find.text('Suria KLCC to KLIA T1'), findsOneWidget);
    expect(find.text('Tue, 10 Nov 2026'), findsOneWidget);
    expect(find.text('Base fare (59.60 km × RM 2.00)'), findsOneWidget);
    expect(find.text('RM 145.80'), findsOneWidget);
    expect(find.text('Invoice INV-2026-0001'), findsOneWidget);
    await shot(tester, 'Customer Invoice and documents');
  });
}
