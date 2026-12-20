import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../api/api_client.dart';
import '../state/session.dart';
import '../theme.dart';
import '../widgets/app_button.dart';
import '../widgets/app_card.dart';
import '../widgets/app_text_field.dart';
import '../widgets/screen_frame.dart';

class CodeScreen extends StatefulWidget {
  const CodeScreen({super.key, required this.session});

  final Session session;

  @override
  State<CodeScreen> createState() => _CodeScreenState();
}

class _CodeScreenState extends State<CodeScreen> {
  final _code = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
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
      await widget.session.verifyCode(_code.text.trim());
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
    final session = widget.session;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          session.showPhone();
        }
      },
      child: ScreenFrame(
        footer: FooterActions(
          back: AppButton(
            label: 'Geri',
            kind: AppButtonKind.quiet,
            onPressed: session.showPhone,
          ),
          primary: AppButton(label: 'Doğrula', busy: _busy, onPressed: _submit),
        ),
        children: [
          Text('Size gelen kodu yazın.', style: serif(28)),
          Text(
            '${session.pendingPhoneLabel} numarasına 6 haneli kod gönderdik.',
            style: sans(17, color: context.palette.inkSoft),
          ),
          AppTextField(
            controller: _code,
            label: 'Doğrulama kodu',
            keyboardType: TextInputType.number,
            autofocus: true,
            maxLength: 6,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly],
            onSubmitted: (_) => _submit(),
          ),
          const NoteText(
            'Gösterim sürümü: SMS gönderilmez, kod her zaman 123456.',
          ),
          if (_error != null) Text(_error!, style: sans(15, weight: 600)),
        ],
      ),
    );
  }
}
