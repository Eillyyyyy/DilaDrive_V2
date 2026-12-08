import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../../models/api_models.dart';
import '../../repositories/transport_repository.dart';
import '../../services/document_opener.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/dd.dart';

bool quotationCanRespond(Json item) =>
    item['status'] == 'ISSUED' &&
    (DateTime.tryParse(text(item['validUntil'], ''))?.isAfter(DateTime.now()) ??
        false);

double? _number(Object? value) =>
    value is num ? value.toDouble() : double.tryParse(text(value, ''));

/// `Base fare (59.60 km × RM 2.00)` when the booking kept its distance and
/// rate, otherwise `Base fare`.
String _baseFareLabel(Json? booking) {
  final distance = _number(booking?['distanceKm']);
  final rate = booking?['rateSnapshot'];
  if (distance == null || _number(rate) == null) return 'Base fare';
  return 'Base fare (${distance.toStringAsFixed(2)} km × ${money(rate)})';
}

/// The `.card` summary at the top of the Quotation and Invoice boards: the
/// document number, the booking it belongs to, then [children].
Widget _summaryCard(String number, String? booking, List<Widget> children) =>
    DdCard(
        child: DdStack(gap: 10, [
      Row(children: [
        Expanded(
            child: Tooltip(
                message: number,
                child: Text(number,
                    maxLines: 1,
                    softWrap: false,
                    overflow: TextOverflow.ellipsis,
                    style: AppText.bold.copyWith(fontFeatures: AppText.num)))),
        if (booking != null && booking.isNotEmpty) ...[
          const SizedBox(width: 8),
          Expanded(
              child: Tooltip(
                  message: 'for $booking',
                  child: Text('for $booking',
                      maxLines: 1,
                      softWrap: false,
                      overflow: TextOverflow.ellipsis,
                      textAlign: TextAlign.right,
                      style: AppText.xs.copyWith(color: AppColors.muted)))),
        ],
      ]),
      ...children,
    ]));

/// Price lines (`.kv` with dark labels), a rule and the big total.
Widget _priceCard(String title, List<(String, Object?)> lines, Object? total) =>
    DdCard(
        child: DdStack(gap: 10, [
      DdSectionLabel(title),
      for (final (label, amount) in lines)
        DdKeyValue(label, money(amount), strongLabel: true, boldValue: false),
      const DdRule(),
      Row(children: [
        const Expanded(child: Text('Total', style: AppText.bold)),
        Text(money(total),
            style: AppText.big.copyWith(fontFeatures: AppText.num)),
      ]),
    ]));

Widget _loadError(Object error, VoidCallback retry) =>
    DdBody([DdErrorBanner(error, onRetry: retry)]);

/// A document in a list: file icon, type and reference, amount and status.
class _DocumentTile extends StatelessWidget {
  const _DocumentTile(
      {required this.title,
      required this.detail,
      required this.amount,
      required this.status,
      required this.onTap});
  final String title, detail;
  final Object? amount, status;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => DdCard(
        onTap: onTap,
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        child: Row(children: [
          Container(
            width: 36,
            height: 42,
            alignment: Alignment.center,
            decoration: BoxDecoration(
                color: AppColors.tint,
                borderRadius: BorderRadius.circular(8),
                border: Border.all(color: AppColors.border)),
            child: const DdIcon(DdIconData.file, color: AppColors.accent),
          ),
          const SizedBox(width: 10),
          Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                Text(title, style: AppText.bold),
                Text(detail,
                    style: AppText.xs.copyWith(
                        color: AppColors.muted, fontFeatures: AppText.num)),
              ])),
          const SizedBox(width: 10),
          Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
            if (amount != null)
              Text(money(amount),
                  style: AppText.bold.copyWith(fontFeatures: AppText.num)),
            if (status != null) ...[
              const SizedBox(height: 4),
              DdBadge(statusLabel(status), tone: statusTone(status)),
            ],
          ]),
        ]),
      );
}

class Quotations extends StatelessWidget {
  const Quotations(this.repo, this.booking, {super.key});
  final TransportRepository repo;
  final String booking;
  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: const DdHeader('Quotations', compact: true),
      body: RemoteView<List<Json>>(
          load: () => repo.quotations(booking),
          loading: const DdLoading(),
          error: _loadError,
          builder: (context, items, reload) => DdBody(gap: 10, [
                if (items.isEmpty)
                  const DdEmpty('No quotations for this booking.'),
                for (final item in items)
                  _DocumentTile(
                      title: quotationNumberOf(item),
                      detail: 'Revision ${text(item['revision'])} · '
                          'Valid until ${longDate(item['validUntil'])}',
                      amount: item['amount'],
                      status: item['status'],
                      onTap: () async {
                        await Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                                builder: (_) => QuotationDetail(
                                    repo, item['id'] as String)));
                        if (context.mounted) reload();
                      }),
              ])));
}

/// "Customer Quotation" board: summary, price breakdown, validity, terms
/// and the Reject / Approve bar while the quotation can still be answered.
class QuotationDetail extends StatefulWidget {
  const QuotationDetail(this.repo, this.id, {super.key});
  final TransportRepository repo;
  final String id;
  @override
  State<QuotationDetail> createState() => _QuotationDetailState();
}

class _QuotationDetailState extends State<QuotationDetail> {
  bool saving = false;
  Object? status;

  Future<(Json, Json, bool)> load() async {
    final item = await widget.repo.get('/quotations/${widget.id}');
    final booking = await widget.repo.get('/bookings/${item['bookingId']}');
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => status = item['status']);
    });
    return (
      {...item, 'bookingReference': bookingReferenceOf(booking)},
      booking,
      quotationCanRespond(item) &&
          booking['status'] == 'PENDING' &&
          booking['estimatedFare'] == item['amount']
    );
  }

  Future<void> decide(bool approve, VoidCallback reload) async {
    if (saving) return;
    final confirmed = await confirm(
        context,
        approve ? 'Approve quotation?' : 'Reject quotation?',
        approve
            ? 'Booking confirmation still requires Admin review.'
            : 'A rejection reason is required.');
    if (!mounted || !confirmed) return;
    String? reason;
    if (!approve) {
      reason = await showDialog<String>(
          context: context, builder: (_) => const _Rejection());
      if (!mounted || reason == null) return;
    }
    setState(() => saving = true);
    try {
      await widget.repo.send('POST', '/quotations/${widget.id}/response', {
        'decision': approve ? 'APPROVE' : 'REJECT',
        if (reason != null) 'rejectionReason': reason
      });
      if (mounted) {
        notify(context, 'Quotation response saved.');
        reload();
      }
    } catch (e) {
      if (mounted) notify(context, e);
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: DdHeader('Quotation',
          compact: true,
          trailing: status == null
              ? null
              : DdBadge(statusLabel(status), tone: statusTone(status))),
      body: RemoteView<(Json, Json, bool)>(
          load: load,
          loading: const DdLoading(),
          error: _loadError,
          builder: (context, data, reload) {
            final (item, booking, eligible) = data;
            final pickup = text(object(booking['pickup'])['address'], '');
            final dropoff = text(object(booking['dropoff'])['address'], '');
            final estimated = _number(booking['estimatedFare']);
            final amount = _number(item['amount']);
            final revision = _number(item['revision']) ?? 1;
            final open = eligible &&
                (DateTime.tryParse(text(item['validUntil'], ''))
                        ?.isAfter(DateTime.now()) ??
                    false);
            final body = DdBody(gap: 12, [
              _summaryCard(
                  quotationNumberOf(item), bookingReferenceOf(item, ''), [
                if (revision > 1)
                  Text('Revision ${revision.toInt()}',
                      style: AppText.xs.copyWith(color: AppColors.muted)),
                if (pickup.isNotEmpty && dropoff.isNotEmpty)
                  DdRoute(
                      pickup: placeName(pickup), dropoff: placeName(dropoff)),
                DdKeyValue('Pickup', shortWhen(booking['pickupAt'])),
                DdKeyValue(
                    'Vehicle', text(object(booking['category'])['name'])),
              ]),
              _priceCard(
                  'Price breakdown',
                  [
                    (
                      // Issued quotations always equal the booking fare,
                      // which is distance × rate; no toll is quoted.
                      estimated != null && estimated == amount
                          ? _baseFareLabel(booking)
                          : 'Quoted fare',
                      item['amount']
                    ),
                  ],
                  item['amount']),
              if (open)
                DdAlert(
                    'Valid until ${longDate(item['validUntil'])}. Respond '
                    'before then; an Admin still needs to confirm your '
                    'booking.',
                    icon: DdIconData.clock,
                    kind: DdAlertKind.warn)
              else if (item['status'] == 'EXPIRED' ||
                  (item['status'] == 'ISSUED' && !quotationCanRespond(item)))
                DdAlert(
                    'This quotation expired on '
                    '${longDate(item['validUntil'])}.',
                    icon: DdIconData.clock,
                    kind: DdAlertKind.bad)
              else if (item['status'] == 'ISSUED')
                DdAlert(
                    'Valid until ${longDate(item['validUntil'])}. '
                    'The booking has changed since this quotation was '
                    'issued, so it can no longer be approved here.',
                    icon: DdIconData.info)
              else if (item['status'] == 'REJECTED')
                DdAlert(text(item['rejectionReason'], 'No reason given.'),
                    title: 'You rejected this quotation',
                    icon: DdIconData.info,
                    kind: DdAlertKind.bad),
              if (item['respondedAt'] != null)
                DdKeyValue('Responded', shortWhen(item['respondedAt'])),
              if (text(item['terms'], '').isNotEmpty)
                DdCard(
                    flat: true,
                    child: DdStack(gap: 6, [
                      const DdSectionLabel('Terms'),
                      Text(text(item['terms']),
                          style: AppText.sm.copyWith(color: AppColors.muted)),
                    ])),
              FileActions(widget.repo, 'QUOTATION', widget.id,
                  title: 'Quotation ${quotationNumberOf(item)}',
                  reference: quotationNumberOf(item)),
            ]);
            if (!open) return body;
            return Column(children: [
              Expanded(child: body),
              DdActionBar(row: true, [
                Expanded(
                    flex: 10,
                    child: DdButton('Reject',
                        kind: DdButtonKind.danger,
                        onPressed:
                            saving ? null : () => decide(false, reload))),
                Expanded(
                    flex: 14,
                    child: DdButton('Approve quotation',
                        busy: saving,
                        onPressed: saving ? null : () => decide(true, reload))),
              ]),
            ]);
          }));
}

class _Rejection extends StatefulWidget {
  const _Rejection();
  @override
  State<_Rejection> createState() => _RejectionState();
}

class _RejectionState extends State<_Rejection> {
  final reason = TextEditingController();
  @override
  void dispose() {
    reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
          title: const Text('Rejection reason'),
          content: TextField(
              controller: reason,
              maxLength: 2000,
              maxLines: 3,
              onChanged: (_) => setState(() {})),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(context),
                child: const Text('Back')),
            FilledButton(
                onPressed: reason.text.trim().isEmpty
                    ? null
                    : () => Navigator.pop(context, reason.text.trim()),
                child: const Text('Reject quotation')),
          ]);
}

class Documents extends StatefulWidget {
  const Documents(this.repo,
      {this.reference, this.bookingId, this.corporate = false, super.key});
  final TransportRepository repo;
  final String? reference;
  final String? bookingId;
  final bool corporate;
  @override
  State<Documents> createState() => _DocumentsState();
}

class _DocumentsState extends State<Documents> {
  static const types = ['QUOTATION', 'PURCHASE_ORDER', 'INVOICE', 'RECEIPT'];
  String? type;
  int page = 0;

  void choose(String? value) => setState(() {
        type = value;
        page = 0;
      });

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: DdHeader('Business documents',
          subtitle: widget.reference, compact: widget.reference != null),
      body: Column(children: [
        SizedBox(
          height: 62,
          child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 8),
              children: [
                for (final kind in [null, ...types])
                  if (kind != 'PURCHASE_ORDER' || widget.corporate)
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: DdChip(kind == null ? 'All' : statusLabel(kind),
                          selected: type == kind, onTap: () => choose(kind)),
                    ),
              ]),
        ),
        Expanded(
            child: RemoteView<ApiPage>(
                key: ValueKey((type, page)),
                load: () => widget.repo.page('/business-documents', {
                      if (type != null) 'type': type!,
                      if (widget.bookingId != null)
                        'bookingId': widget.bookingId!,
                      'page': '$page'
                    }),
                loading: const DdLoading(),
                error: _loadError,
                builder: (context, data, reload) => DdBody(
                        gap: 10,
                        padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
                        [
                          if (data.items.isEmpty)
                            const DdEmpty('No documents found.'),
                          for (final item in data.items)
                            if (item['type'] != 'PURCHASE_ORDER' ||
                                widget.corporate)
                              _DocumentTile(
                                  title: statusLabel(item['type']),
                                  detail: [
                                    text(item['reference']),
                                    if (item['bookingReference'] != null &&
                                        widget.reference == null)
                                      'for ${item['bookingReference']}',
                                    if (item['documentAt'] != null)
                                      longDate(item['documentAt']),
                                  ].join(' · '),
                                  amount: item['amount'],
                                  status: item['type'] == 'QUOTATION'
                                      ? item['status']
                                      : null,
                                  onTap: () => Navigator.push(
                                      context,
                                      MaterialPageRoute<void>(
                                          builder: (_) => DocumentDetail(
                                              widget.repo,
                                              item['type'] as String,
                                              item['id'] as String)))),
                          if (page > 0 || data.hasNext)
                            DdButtonRow([
                              if (page > 0)
                                DdButton('Previous page',
                                    kind: DdButtonKind.secondary,
                                    onPressed: () => setState(() => page--)),
                              if (data.hasNext)
                                DdButton('Next page',
                                    kind: DdButtonKind.secondary,
                                    onPressed: () => setState(() => page++)),
                            ]),
                        ]))),
      ]));
}

/// "Customer Invoice and documents" board for invoices, and the same layout
/// for purchase orders and receipts. Quotations open [QuotationDetail].
class DocumentDetail extends StatefulWidget {
  const DocumentDetail(this.repo, this.kind, this.id, {super.key});
  final TransportRepository repo;
  final String kind, id;
  @override
  State<DocumentDetail> createState() => _DocumentDetailState();
}

class _DocumentDetailState extends State<DocumentDetail> {
  Object? status;

  /// The document, plus its booking for the route, rate and status. The
  /// booking is optional: the document still shows if it cannot be read.
  Future<(Json, Json?)> load() async {
    final response = await widget.repo
        .get('/business-documents/${widget.kind}/${widget.id}');
    final item = object(response['document']);
    Json? booking;
    if (item['bookingId'] != null) {
      try {
        booking = await widget.repo.get('/bookings/${item['bookingId']}');
      } catch (_) {
        booking = null;
      }
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() => status = booking?['status']);
    });
    return (item, booking);
  }

  @override
  Widget build(BuildContext context) {
    if (widget.kind == 'QUOTATION') {
      return QuotationDetail(widget.repo, widget.id);
    }
    final title = statusLabel(widget.kind);
    return Scaffold(
        appBar: DdHeader(title,
            compact: true,
            trailing: status == null
                ? null
                : DdBadge(statusLabel(status), tone: statusTone(status))),
        body: RemoteView<(Json, Json?)>(
            load: load,
            loading: const DdLoading(),
            error: _loadError,
            builder: (context, data, reload) {
              final (item, booking) = data;
              final snapshot = object(item['snapshot']);
              final number = text(item['number'] ?? item['reference']);
              final bookingReference =
                  snapshot['bookingReference'] ?? booking?['reference'];
              final company = [
                snapshot['company'],
                snapshot['companyDetails'],
              ].where((part) => text(part, '').isNotEmpty).join(' · ');
              final pickup =
                  snapshot['pickup'] ?? object(booking?['pickup'])['address'];
              final dropoff =
                  snapshot['dropoff'] ?? object(booking?['dropoff'])['address'];
              final service =
                  DateTime.tryParse(text(snapshot['serviceTime'], ''));
              final extraMinutes = _number(snapshot['extraMinutes']) ?? 0;
              final extraCharge = _number(snapshot['extraCharge']) ?? 0;
              final amount = item['amount'] ?? item['amountReceived'];
              return DdBody(gap: 12, [
                _summaryCard(number, text(bookingReference, ''), [
                  if (company.isNotEmpty)
                    Text(company,
                        style: AppText.sm.copyWith(color: AppColors.muted)),
                  const DdRule(),
                  if (pickup != null && dropoff != null)
                    DdKeyValue('Trip',
                        '${placeName(pickup)} to ${placeName(dropoff)}'),
                  if (service != null)
                    DdKeyValue('Date', dayHeading(service))
                  else if (booking?['pickupAt'] != null)
                    DdKeyValue('Date', longDate(booking!['pickupAt'])),
                  if (item['date'] != null)
                    DdKeyValue('PO date', longDate(item['date'])),
                  if (item['paymentMethod'] != null)
                    DdKeyValue(
                        'Payment method', statusLabel(item['paymentMethod'])),
                  if (item['paymentDate'] != null)
                    DdKeyValue('Payment date', longDate(item['paymentDate'])),
                  if (item['paymentReference'] != null)
                    DdKeyValue(
                        'Payment reference', text(item['paymentReference'])),
                ]),
                if (snapshot['baseFare'] != null)
                  _priceCard(
                      'Charges',
                      [
                        (_baseFareLabel(booking), snapshot['baseFare']),
                        if (snapshot['tollFee'] != null)
                          ('Toll', snapshot['tollFee']),
                        if (snapshot['parkingFee'] != null)
                          ('Parking', snapshot['parkingFee']),
                        if (extraMinutes > 0 || extraCharge.abs() >= .005)
                          (
                            extraMinutes > 0
                                ? 'Extra time (${extraMinutes.toInt()} min)'
                                : 'Extra charge',
                            extraCharge
                          ),
                      ],
                      snapshot['finalFare'] ?? amount)
                else
                  _priceCard(widget.kind == 'RECEIPT' ? 'Payment' : 'Amount',
                      const [], amount),
                FileActions(widget.repo, widget.kind, widget.id,
                    title: '$title $number', reference: number),
              ]);
            }));
  }
}

/// DOCUMENTS section: the PDF row with Download, and Preview below it.
class FileActions extends StatefulWidget {
  const FileActions(this.repo, this.kind, this.id,
      {this.title, required this.reference, super.key});
  final TransportRepository repo;
  final String kind, id;
  final String? title;
  final String reference;
  @override
  State<FileActions> createState() => _FileActionsState();
}

class _FileActionsState extends State<FileActions> {
  bool busy = false;
  Future<void> open(bool download) async {
    if (busy) return;
    setState(() => busy = true);
    try {
      await DocumentOpener(widget.repo).pdf(
          '/business-documents/${widget.kind}/${widget.id}/pdf',
          widget.reference,
          download: download);
      if (mounted && download) {
        notify(
            context,
            kIsWeb
                ? 'PDF download started.'
                : 'PDF saved to private app storage.');
      }
    } catch (error) {
      if (mounted) notify(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => DdStack(gap: 8, [
        const DdSectionLabel('Documents'),
        DdDocumentRow(
            title: widget.title ?? statusLabel(widget.kind),
            kind: 'PDF',
            busy: busy,
            onDownload: () => open(true)),
        Align(
            alignment: Alignment.centerRight,
            child: DdLink('Preview PDF',
                onPressed: busy ? null : () => open(false))),
      ]);
}
