import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../../controllers/session_controller.dart';
import '../../models/api_models.dart';
import '../../widgets/common.dart';

class Profile extends StatelessWidget {
  const Profile(this.session,
      {required this.notifications, this.documents, super.key});
  final SessionController session;
  final VoidCallback notifications;
  final VoidCallback? documents;
  @override
  Widget build(BuildContext context) => ListenableBuilder(
      listenable: session,
      builder: (context, _) {
        final account = object(session.profile['account']);
        final customer = object(session.profile['customer']);
        final driver = object(session.profile['driver']);
        return Content([
          section(context, text(account['fullName'])),
          Text(text(account['email'])),
          if (account['phone'] != null) Text(text(account['phone'])),
          if (customer.isNotEmpty) ...[
            StatusBadge(customer['verificationStatus']),
            if (customer['rejectionReason'] != null)
              Text('Verification reason: ${customer['rejectionReason']}'),
            if (customer['companyName'] != null)
              Text(text(customer['companyName'])),
          ],
          if (driver.isNotEmpty) ...[
            Text('Licence: ${text(driver['licenceNumber'])}'),
            Text('Expiry: ${text(driver['licenceExpiryDate'])}'),
            OutlinedButton(
                onPressed: () async {
                  try {
                    final image = await session.repository
                        .file('/accounts/${account['id']}/documents/LICENCE');
                    if (context.mounted) {
                      await showDialog<void>(
                          context: context,
                          builder: (_) => Dialog(
                              child: InteractiveViewer(
                                  child: Image.memory(image))));
                    }
                  } catch (e) {
                    if (context.mounted) notify(context, e);
                  }
                },
                child: const Text('View licence image')),
          ],
          ListTile(
              leading: const Icon(Icons.edit_outlined),
              title: const Text('Edit profile'),
              onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute<void>(
                      builder: (_) => EditProfile(session)))),
          ListTile(
              leading: const Icon(Icons.notifications_outlined),
              title: const Text('Notifications'),
              onTap: notifications),
          if (documents != null)
            ListTile(
                leading: const Icon(Icons.folder_outlined),
                title: const Text('Business documents'),
                onTap: documents),
          OutlinedButton(
              onPressed: () async {
                if (await confirm(
                    context, 'Sign out?', 'You will need to sign in again.',
                    action: 'Sign out')) {
                  await session.logout();
                }
              },
              child: const Text('Sign out')),
        ]);
      });
}

class EditProfile extends StatefulWidget {
  const EditProfile(this.session, {super.key});
  final SessionController session;
  @override
  State<EditProfile> createState() => _EditProfileState();
}

class _EditProfileState extends State<EditProfile> {
  late final account = object(widget.session.profile['account']);
  late final customer = object(widget.session.profile['customer']);
  late final driver = object(widget.session.profile['driver']);
  late final sources = {...account, ...customer, ...driver};
  late final entries = {
    for (final k in [
      'fullName',
      'phone',
      'companyName',
      'companyRegNo',
      'companyAddress',
      'contactPerson',
      'licenceNumber',
      'licenceExpiryDate'
    ])
      k: TextEditingController(text: text(sources[k], ''))
  };
  final form = GlobalKey<FormState>();
  XFile? image;
  bool busy = false;
  @override
  void dispose() {
    for (final c in entries.values) {
      c.dispose();
    }
    super.dispose();
  }

  String val(String name) => entries[name]!.text.trim();
  Future<void> pick() async {
    try {
      final result = await ImagePicker()
          .pickImage(source: ImageSource.gallery, imageQuality: 85);
      if (mounted && result != null) setState(() => image = result);
    } catch (e) {
      if (mounted) notify(context, e);
    }
  }

  Future<void> save() async {
    if (!form.currentState!.validate()) return;
    final corporate = customer['type'] == 'CORPORATE';
    final licenceChanged = driver.isNotEmpty &&
        (image != null ||
            val('licenceNumber') != text(driver['licenceNumber'], '') ||
            val('licenceExpiryDate') != text(driver['licenceExpiryDate'], ''));
    if (licenceChanged &&
        (!RegExp(r'^\d{4}-\d\d-\d\d$').hasMatch(val('licenceExpiryDate')) ||
            DateTime.tryParse(val('licenceExpiryDate')) == null)) {
      notify(context, 'Enter a licence expiry date in YYYY-MM-DD format.');
      return;
    }
    final companyChanged = corporate &&
        ['companyName', 'companyRegNo', 'companyAddress', 'contactPerson']
            .any((k) => val(k) != text(customer[k], ''));
    final data = <String, dynamic>{
      if (val('fullName') != text(account['fullName'], ''))
        'fullName': val('fullName'),
      if (val('phone') != text(account['phone'], '')) 'phone': val('phone'),
      if (companyChanged)
        'customer': {
          for (final key in [
            'companyName',
            'companyRegNo',
            'companyAddress',
            'contactPerson'
          ])
            key: val(key)
        },
      if (licenceChanged)
        'driver': {
          'licenceNumber': val('licenceNumber'),
          'licenceExpiryDate': val('licenceExpiryDate')
        },
    };
    if (data.isEmpty) {
      Navigator.pop(context);
      return;
    }
    setState(() => busy = true);
    try {
      final repo = widget.session.repository;
      if (image == null) {
        await repo.send('PATCH', '/accounts/me', data);
      } else {
        await repo.api.image(
            'PATCH', '/accounts/me', 'licenceImage', image!.path,
            jsonPart: 'account', metadata: data);
      }
      await widget.session.refresh();
      if (mounted) {
        notify(context, 'Profile saved.');
        Navigator.pop(context);
      }
    } catch (e) {
      if (mounted) notify(context, e);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
      appBar: AppBar(title: const Text('Edit profile')),
      body: Form(
          key: form,
          child: Content([
            field(entries['fullName']!, 'Full name', required: true),
            field(entries['phone']!, 'Phone', keyboard: TextInputType.phone),
            if (customer['type'] == 'CORPORATE') ...[
              field(entries['companyName']!, 'Company name', required: true),
              field(entries['companyRegNo']!, 'Registration number'),
              field(entries['companyAddress']!, 'Company address',
                  required: true),
              field(entries['contactPerson']!, 'Contact person',
                  required: true),
            ],
            if (driver.isNotEmpty) ...[
              field(entries['licenceNumber']!, 'Licence number',
                  required: true),
              field(
                  entries['licenceExpiryDate']!, 'Licence expiry (YYYY-MM-DD)',
                  required: true),
              OutlinedButton(
                  onPressed: busy ? null : pick,
                  child: Text(
                      image == null ? 'Replace licence image' : image!.name)),
            ],
            FilledButton(
                onPressed: busy ? null : save,
                child: Text(busy ? 'Saving…' : 'Save profile')),
          ])));
}
