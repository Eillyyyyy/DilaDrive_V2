import 'package:flutter/material.dart';
import '../../models/api_models.dart';
import '../../repositories/transport_repository.dart';
import '../../services/document_opener.dart';
import '../../widgets/common.dart';

class Quotations extends StatelessWidget {
  const Quotations(this.repo, this.booking, {super.key});
  final TransportRepository repo;
  final String booking;
  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Quotations')),
      body: RemoteView<List<Json>>(
          load: () => repo.quotations(booking),
          builder: (context, items, reload) => Content([
                if (items.isEmpty)
                  const Text('No quotations for this booking.'),
                for (final item in items)
                  Card(
                      child: ListTile(
                          title: Text(text(item['number'])),
                          subtitle: Text(
                              '${statusLabel(item['status'])} · ${money(item['amount'])}'),
                          trailing: const Icon(Icons.chevron_right),
                          onTap: () async {
                            await Navigator.push(
                                context,
                                MaterialPageRoute<void>(
                                    builder: (_) => QuotationDetail(
                                        repo, item['id'] as String)));
                            if (context.mounted) reload();
                          })),
              ])));
}

class QuotationDetail extends StatefulWidget {
  const QuotationDetail(this.repo, this.id, {super.key});
  final TransportRepository repo;
  final String id;
  @override
  State<QuotationDetail> createState() => _QuotationDetailState();
}

class _QuotationDetailState extends State<QuotationDetail> {
  bool saving = false;

  Future<(Json, bool)> load() async {
    final item = await widget.repo.get('/quotations/${widget.id}');
    if (item['status'] != 'ISSUED') return (item, false);
    final booking = await widget.repo.get('/bookings/${item['bookingId']}');
    return (item, booking['status'] == 'PENDING' &&
        booking['estimatedFare'] == item['amount']);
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
      appBar: AppBar(title: const Text('Quotation')),
      body: RemoteView<(Json, bool)>(
          load: load,
          builder: (context, data, reload) {
            final (item, eligible) = data;
            return Content([
                section(context, text(item['number'])),
                StatusBadge(item['status']),
                Text('Revision ${item['revision']} · ${money(item['amount'])}'),
                Text('Valid until ${malaysiaDisplay(item['validUntil'])}'),
                if (item['terms'] != null) Text(text(item['terms'])),
                if (item['rejectionReason'] != null)
                  Text(text(item['rejectionReason'])),
                if (eligible &&
                    (DateTime.tryParse(text(item['validUntil'], ''))
                            ?.isAfter(DateTime.now()) ??
                        false)) ...[
                  FilledButton(
                      onPressed: saving ? null : () => decide(true, reload),
                      child: const Text('Approve')),
                  OutlinedButton(
                      onPressed: saving ? null : () => decide(false, reload),
                      child: const Text('Reject')),
                ],
                FileActions(widget.repo, 'QUOTATION', widget.id),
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
  const Documents(this.repo, {this.reference, super.key});
  final TransportRepository repo;
  final String? reference;
  @override
  State<Documents> createState() => _DocumentsState();
}

class _DocumentsState extends State<Documents> {
  static const types = ['QUOTATION', 'PURCHASE_ORDER', 'INVOICE', 'RECEIPT'];
  String? type;
  int page = 0;
  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Business documents')),
      body: Column(children: [
        Padding(
            padding: const EdgeInsets.all(16),
            child: DropdownButtonFormField<String>(
                decoration: const InputDecoration(labelText: 'Document type'),
                initialValue: type ?? '',
                items: [
                  const DropdownMenuItem(
                      value: '', child: Text('All documents')),
                  for (final kind in types)
                    DropdownMenuItem(
                        value: kind, child: Text(statusLabel(kind))),
                ],
                onChanged: (value) => setState(() {
                      type = value == '' ? null : value;
                      page = 0;
                    }))),
        Expanded(
            child: RemoteView<ApiPage>(
                key: ValueKey((type, page)),
                load: () => widget.repo.page('/business-documents', {
                      if (type != null) 'type': type!,
                      if (widget.reference != null)
                        'reference': widget.reference!,
                      'page': '$page'
                    }),
                builder: (context, data, reload) => Content([
                      if (data.items.isEmpty) const Text('No documents found.'),
                      for (final item in data.items)
                        Card(
                            child: ListTile(
                                title: Text(statusLabel(item['type'])),
                                subtitle: Text(
                                    '${text(item['reference'])} · ${money(item['amount'])}'),
                                trailing: const Icon(Icons.chevron_right),
                                onTap: () => Navigator.push(
                                    context,
                                    MaterialPageRoute<void>(
                                        builder: (_) => DocumentDetail(
                                            widget.repo,
                                            item['type'] as String,
                                            item['id'] as String))))),
                      if (page > 0)
                        OutlinedButton(
                            onPressed: () => setState(() => page--),
                            child: const Text('Previous page')),
                      if (data.hasNext)
                        OutlinedButton(
                            onPressed: () => setState(() => page++),
                            child: const Text('Next page')),
                    ]))),
      ]));
}

class DocumentDetail extends StatelessWidget {
  const DocumentDetail(this.repo, this.kind, this.id, {super.key});
  final TransportRepository repo;
  final String kind, id;
  @override
  Widget build(BuildContext context) {
    if (kind == 'QUOTATION') return QuotationDetail(repo, id);
    return Scaffold(
        appBar: AppBar(title: Text(statusLabel(kind))),
        body: RemoteView<Json>(
            load: () => repo.get('/business-documents/$kind/$id'),
            builder: (context, response, reload) {
              final item = object(response['document']);
              final breakdown = object(item['snapshot']);
              return Content([
                section(context, text(item['number'] ?? item['reference'])),
                Text(money(item['amount'] ?? item['amountReceived'])),
                Text(malaysiaDisplay(item['issuedAt'] ?? item['recordedAt'])),
                if (item['date'] != null) Text('PO date: ${item['date']}'),
                if (item['paymentMethod'] != null)
                  Text('Payment method: ${item['paymentMethod']}'),
                if (item['paymentDate'] != null)
                  Text('Payment date: ${malaysiaDisplay(item['paymentDate'])}'),
                if (item['paymentReference'] != null)
                  Text('Payment reference: ${item['paymentReference']}'),
                for (final key in [
                  'baseFare',
                  'tollFee',
                  'parkingFee',
                  'extraMinutes',
                  'extraCharge'
                ])
                  if (breakdown[key] != null)
                    Text(
                        '${key.replaceAllMapped(RegExp('[A-Z]'), (m) => ' ${m[0]!.toLowerCase()}')}: ${key == 'extraMinutes' ? breakdown[key] : money(breakdown[key])}'),
                FileActions(repo, kind, id),
              ]);
            }));
  }
}

class FileActions extends StatefulWidget {
  const FileActions(this.repo, this.kind, this.id, {super.key});
  final TransportRepository repo;
  final String kind, id;
  @override
  State<FileActions> createState() => _FileActionsState();
}

class _FileActionsState extends State<FileActions> {
  bool busy = false;
  Future<void> open(bool download) async {
    setState(() => busy = true);
    try {
      await DocumentOpener(widget.repo).pdf(
          '/business-documents/${widget.kind}/${widget.id}/pdf', widget.id,
          download: download);
      if (mounted && download) {
        notify(context, 'PDF saved to private app storage.');
      }
    } catch (error) {
      if (mounted) notify(context, error);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Wrap(spacing: 8, children: [
        OutlinedButton.icon(
            onPressed: busy ? null : () => open(false),
            icon: const Icon(Icons.picture_as_pdf_outlined),
            label: const Text('Preview PDF')),
        OutlinedButton.icon(
            onPressed: busy ? null : () => open(true),
            icon: const Icon(Icons.download_outlined),
            label: const Text('Download PDF')),
      ]);
}
