import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../api/api_client.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/app_button.dart';
import '../widgets/app_card.dart';
import '../widgets/app_text_field.dart';
import '../widgets/screen_frame.dart';

class PhoneScreen extends StatefulWidget {
  const PhoneScreen({super.key, required this.session});

  final Session session;

  @override
  State<PhoneScreen> createState() => _PhoneScreenState();
}

class _PhoneScreenState extends State<PhoneScreen> {
  late final TextEditingController _phone;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _phone = TextEditingController(text: widget.session.pendingPhoneLabel);
  }

  @override
  void dispose() {
    _phone.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) {
      return;
    }

    setState(() {
      _busy = true;
      _error = null;
    });

    try {
      await widget.session.requestCode(_phone.text.trim());
    } on ApiException catch (error) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = error.message;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          widget.session.showWelcome();
        }
      },
      child: ScreenFrame(
        footer: FooterActions(
          back: AppButton(
            label: 'Geri',
            kind: AppButtonKind.quiet,
            onPressed: widget.session.showWelcome,
          ),
          primary: AppButton(
            label: 'Kod gönder',
            busy: _busy,
            onPressed: _submit,
          ),
        ),
        children: [
          Text('Telefon numaranızla girin.', style: serif(28)),
          AppTextField(
            controller: _phone,
            label: 'Cep telefonu',
            hint: '05XX XXX XX XX',
            keyboardType: TextInputType.phone,
            autofocus: true,
            inputFormatters: [
              FilteringTextInputFormatter.allow(RegExp(r'[0-9 ]')),
              TextInputFormatter.withFunction(
                (previous, next) =>
                    next.text.replaceAll(' ', '').length > 11 ? previous : next,
              ),
            ],
            onSubmitted: (_) => _submit(),
          ),
          const NoteText('Yalnız doğrulama ve plan mesajı için kullanılır.'),
          if (_error != null) Text(_error!, style: sans(15, weight: 600)),
        ],
      ),
    );
  }
}
