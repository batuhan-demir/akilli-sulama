"""Turns the daily pump plan into a short message for the farmer.

Two writers: a fixed template that always works, and Claude when credentials are present.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import date
from pathlib import Path

MODEL = "claude-opus-5-5"
FALLBACK_BETA = "server-side-fallback-2026-07-01"
MAX_TOKENS = 2000
MAX_MESSAGE_CHARS = 320

MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]
WEEKDAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]

SYSTEM_PROMPT = f"""Bir sulama uygulamasının çiftçiye gönderdiği günlük SMS'i yazıyorsun.

Okuyan kişi tarlasında çalışan bir çiftçi; mesajı telefonunda bir kez okuyup pompasını ona göre ayarlayacak.
Elektrik piyasası terimlerini bilmiyor, bilmesi de gerekmiyor: ona hangi gün, hangi saatlerde pompayı
çalıştıracağını ve bunun ona ne kazandırdığını söyle.

Kurallar:
- Türkçe, sade ve saygılı bir dille yaz ("siz" hitabı). En çok {MAX_MESSAGE_CHARS} karakter.
- Günü ve saat aralıklarını sana verildiği gibi, değiştirmeden yaz.
- Yalnız sana verilen rakamları kullan. Tasarruf rakamı verilmediyse tasarruftan söz etme.
- Emoji, başlık, madde işareti ve imza kullanma. Yalnız mesaj metnini döndür."""


@dataclass(frozen=True)
class Plan:
    day: date
    hours_text: str
    pump_kw: float
    pump_hours: int
    saving_tl: float | None
    saving_pct: float | None
    cheapest_hour: int
    most_expensive_hour: int
    pump_count: int = 1


def format_day(day: date) -> str:
    return f"{day.day} {MONTHS[day.month - 1]} {WEEKDAYS[day.weekday()]}"


def format_tl(amount: float) -> str:
    return f"{amount:,.0f} TL".replace(",", ".")


def has_saving(plan: Plan) -> bool:
    return plan.saving_tl is not None and plan.saving_tl >= 1


def template_message(plan: Plan) -> str:
    if plan.pump_count > 1:
        opening = f"{format_day(plan.day)}: {plan.pump_count} pompanın sırası hazır. Pompalar {plan.hours_text} arasında çalışacak."
    else:
        opening = f"{format_day(plan.day)}: pompanızı {plan.hours_text} arasında çalıştırın."

    parts = [opening, "Elektriğin en ucuz saatleri bunlar."]

    if has_saving(plan):
        parts.append(f"Bugünkü alışkanlığınıza göre yaklaşık {format_tl(plan.saving_tl)} (%{plan.saving_pct:.0f}) tasarruf.")

    parts.append(f"En pahalı saat {plan.most_expensive_hour:02d}:00; o saatte pompa kapalı kalsın.")

    return " ".join(parts)


def plan_facts(plan: Plan) -> str:
    lines = [
        f"Gün: {format_day(plan.day)}",
        f"Pompanın çalışacağı saatler: {plan.hours_text}",
        f"Pompa sayısı: {plan.pump_count}",
        f"Günlük çalışma süresi: {plan.pump_hours} saat",
        f"Elektriğin en ucuz saati: {plan.cheapest_hour:02d}:00",
        f"Elektriğin en pahalı saati: {plan.most_expensive_hour:02d}:00",
    ]

    if has_saving(plan):
        lines.append(f"Bugünkü alışkanlığa göre tasarruf: {format_tl(plan.saving_tl)} (%{plan.saving_pct:.0f})")
    else:
        lines.append("Tasarruf rakamı: yok")

    return "\n".join(lines)


def llm_available() -> bool:
    try:
        import anthropic  # noqa: F401
    except ImportError:
        return False

    has_env_credentials = bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN"))
    has_login_profile = (Path.home() / ".config" / "anthropic").exists()

    return has_env_credentials or has_login_profile


def llm_message(plan: Plan) -> tuple[str | None, str | None]:
    """Returns (message, error). Exactly one of them is None."""
    import anthropic

    try:
        client = anthropic.Anthropic()
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=MAX_TOKENS,
            betas=[FALLBACK_BETA],
            fallbacks="default",
            output_config={"effort": "low"},
            system=SYSTEM_PROMPT,
            messages=[{"role": "user", "content": plan_facts(plan)}],
        )
    except anthropic.AuthenticationError:
        return None, "kimlik doğrulanamadı"
    except anthropic.RateLimitError:
        return None, "istek sınırı aşıldı"
    except anthropic.APIStatusError as error:
        return None, f"API hatası {error.status_code}"
    except anthropic.APIConnectionError:
        return None, "bağlantı kurulamadı"
    except Exception as error:  # noqa: BLE001  paneli hiçbir API ya da SDK hatası çökertmemeli
        return None, type(error).__name__

    if response.stop_reason == "refusal":
        return None, "model yanıt vermedi"

    text = "".join(block.text for block in response.content if block.type == "text").strip()

    if not text:
        return None, "boş yanıt"

    return text, None
