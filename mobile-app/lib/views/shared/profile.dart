import 'package:flutter/material.dart';
import '../../controllers/session_controller.dart';
import '../../models/api_models.dart';
import '../../theme/app_theme.dart';
import '../../widgets/common.dart';
import '../../widgets/dd.dart';
import '../customer/update_account.dart';

/// Sign out as the board's full-width danger button, after confirmation.
class SignOutButton extends StatelessWidget {
  const SignOutButton(this.session, {super.key});
  final SessionController session;
  @override
  Widget build(BuildContext context) =>
      DdButton('Sign out', kind: DdButtonKind.danger, onPressed: () async {
        if (await confirm(
            context, 'Sign out?', 'You will need to sign in again.',
            action: 'Sign out')) {
          await session.logout();
        }
      });
}

/// Profile tab body: [children] scroll, and [footer] sits at the bottom of
/// the screen when they are short (`margin-top:auto`).
class ProfileLayout extends StatelessWidget {
  const ProfileLayout(
      {required this.content, required this.footer, this.gap = 14, super.key});
  final double gap;
  final List<Widget> content;
  final Widget footer;
  @override
  Widget build(BuildContext context) => CustomScrollView(slivers: [
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
          sliver: SliverList.list(children: [
            for (var i = 0; i < content.length; i++) ...[
              if (i > 0) SizedBox(height: gap),
              content[i],
            ],
          ]),
        ),
        SliverFillRemaining(
          hasScrollBody: false,
          child: Padding(
            padding: EdgeInsets.fromLTRB(20, gap, 20, 16),
            child: Align(alignment: Alignment.bottomCenter, child: footer),
          ),
        ),
      ]);
}

/// The board's identity card: avatar, name, role line and a status badge.
class ProfileIdentity extends StatelessWidget {
  const ProfileIdentity(
      {required this.name, required this.role, this.status, super.key});
  final String name, role;
  final Object? status;
  @override
  Widget build(BuildContext context) => DdCard(
        padding: const EdgeInsets.all(16),
        child: Row(children: [
          DdAvatar(name, size: 56),
          const SizedBox(width: 12),
          Expanded(
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                Text(name, style: AppText.bold.copyWith(fontSize: 16)),
                Text(role, style: AppText.sm.copyWith(color: AppColors.muted)),
              ])),
          if (status != null) ...[
            const SizedBox(width: 10),
            DdBadge(statusLabel(status), tone: statusTone(status)),
          ],
        ]),
      );
}

/// "Customer Profile" board.
class Profile extends StatelessWidget {
  const Profile(this.session,
      {required this.notifications,
      this.documents,
      this.unread = 0,
      super.key});
  final SessionController session;
  final VoidCallback notifications;
  final VoidCallback? documents;
  final int unread;

  @override
  Widget build(BuildContext context) {
    final account = object(session.profile['account']);
    final customer = object(session.profile['customer']);
    final corporate = customer['type'] == 'CORPORATE';
    final name = text(account['fullName']);
    return Column(children: [
      const DdHeader('Profile', onBack: null),
      Expanded(
        child: ProfileLayout(
          content: [
            ProfileIdentity(
                name: name,
                role: customer.isEmpty
                    ? statusLabel(account['role'])
                    : corporate
                        ? 'Corporate customer'
                        : 'Individual customer',
                status: customer['verificationStatus']),
            if (customer['verificationStatus'] == 'REJECTED')
              DdAlert(
                  text(customer['rejectionReason'],
                      'Your account verification was rejected.'),
                  title: 'Verification rejected',
                  icon: DdIconData.info,
                  kind: DdAlertKind.bad),
            DdCard(
                child: DdStack(gap: 12, [
              DdSectionLabel('Account',
                  trailing: customer.isEmpty
                      ? null
                      : DdLink('Edit profile',
                          onPressed: () => Navigator.push<void>(
                              context,
                              MaterialPageRoute(
                                  builder: (_) => UpdateAccount(session))))),
              DdKeyValue('Email', text(account['email'])),
              DdKeyValue('Phone', text(account['phone'], 'Not provided')),
            ])),
            if (corporate)
              DdCard(
                  child: DdStack(gap: 12, [
                const DdSectionLabel('Company'),
                DdKeyValue('Company', text(customer['companyName'])),
                DdKeyValue('Registration no.',
                    text(customer['companyRegNo'], 'Not provided')),
                DdKeyValue('Address', text(customer['companyAddress'])),
                DdKeyValue('Contact person', text(customer['contactPerson'])),
              ])),
            DdCard(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              child: Column(children: [
                DdListRow(
                    icon: DdIconData.bell,
                    label: 'Notifications',
                    onTap: notifications,
                    trailing: unread > 0
                        ? DdBadge('$unread new',
                            tone: (AppColors.info, AppColors.infoText))
                        : null),
                if (documents != null) ...[
                  const DdRule(),
                  DdListRow(
                      icon: DdIconData.file,
                      label: 'Quotations and invoices',
                      onTap: documents),
                ],
              ]),
            ),
          ],
          footer: SignOutButton(session),
        ),
      ),
    ]);
  }
}
