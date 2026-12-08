import 'package:flutter/material.dart';
import '../../controllers/session_controller.dart';
import '../../models/api_models.dart';
import '../../widgets/common.dart';
import '../../widgets/dd.dart';
import '../shared/profile.dart';

/// "Customer Edit profile" board: name and phone, the locked sign-in email,
/// and the company fields for corporate accounts.
class UpdateAccount extends StatefulWidget {
  const UpdateAccount(this.session, {super.key});
  final SessionController session;
  @override
  State<UpdateAccount> createState() => _UpdateAccountState();
}

class _UpdateAccountState extends State<UpdateAccount> {
  final form = GlobalKey<FormState>();
  late final account = object(widget.session.profile['account']);
  late final customer = object(widget.session.profile['customer']);
  bool get corporate => customer['type'] == 'CORPORATE';
  static const companyFields = {
    'companyName': 'Company name',
    'companyRegNo': 'Company registration number',
    'companyAddress': 'Company address',
    'contactPerson': 'Contact person',
  };
  late final values = {
    'fullName': TextEditingController(text: text(account['fullName'], '')),
    'phone': TextEditingController(text: text(account['phone'], '')),
    if (corporate)
      for (final key in companyFields.keys)
        key: TextEditingController(text: text(customer[key], '')),
  };
  late final email = TextEditingController(text: text(account['email'], ''));
  bool saving = false;
  Object? error;

  @override
  void dispose() {
    for (final value in values.values) {
      value.dispose();
    }
    email.dispose();
    super.dispose();
  }

  String read(String key) => values[key]!.text.trim();

  Future<void> save() async {
    if (saving || !form.currentState!.validate()) return;
    setState(() {
      saving = true;
      error = null;
    });
    try {
      await widget.session.repository.updateCustomer(
        fullName: read('fullName'),
        phone: read('phone'),
        company: corporate
            ? {for (final key in companyFields.keys) key: read(key)}
            : null,
      );
      await widget.session.refresh();
      if (mounted) {
        notify(context, 'Account updated.');
        Navigator.pop(context);
      }
    } catch (failure) {
      if (mounted) setState(() => error = failure);
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  String? Function(String?) required(String label) =>
      (value) => value == null || value.trim().isEmpty ? 'Enter $label' : null;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: const DdHeader('Edit profile'),
        body: Form(
          key: form,
          child: ProfileLayout(
            gap: 16,
            content: [
              DdTextField(
                  label: 'Full name',
                  controller: values['fullName']!,
                  enabled: !saving,
                  autofillHints: const [AutofillHints.name],
                  textInputAction: TextInputAction.next,
                  validator: required('Full name')),
              DdTextField(
                  label: 'Email',
                  controller: email,
                  readOnly: true,
                  helper:
                      'Your email is used to sign in and cannot be changed here.'),
              DdTextField(
                  label: 'Phone number',
                  controller: values['phone']!,
                  enabled: !saving,
                  keyboard: TextInputType.phone,
                  autofillHints: const [AutofillHints.telephoneNumber],
                  validator: (value) => (value?.trim().length ?? 0) > 30
                      ? 'Use at most 30 characters'
                      : null),
              if (corporate) ...[
                const DdRule(),
                const DdSectionLabel('Company'),
                for (final entry in companyFields.entries)
                  DdTextField(
                      label: entry.value,
                      controller: values[entry.key]!,
                      enabled: !saving,
                      optional: entry.key == 'companyRegNo',
                      maxLines: entry.key == 'companyAddress' ? 4 : 1,
                      minHeight: entry.key == 'companyAddress' ? 84 : 52,
                      validator: entry.key == 'companyRegNo'
                          ? null
                          : required(entry.value)),
              ],
              if (error != null)
                DdAlert(error.toString(),
                    icon: DdIconData.info, kind: DdAlertKind.bad),
            ],
            footer: DdButton('Save changes',
                busy: saving, onPressed: saving ? null : save),
          ),
        ),
      );
}
