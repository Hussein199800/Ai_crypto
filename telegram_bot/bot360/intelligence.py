"""The control bot's client for the site's shared analysis and archive."""

from __future__ import annotations

import io
import logging
import os
import re
import uuid
from urllib.parse import urlsplit

import httpx

LOG = logging.getLogger(__name__)
REPORT_ID = re.compile(r"c[a-z0-9]{24}")
ASSET_QUERY = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9-]{0,99}")
ACTIONS = {
    "حلل السوق": "market",
    "/market": "market",
    "🌐 تحليل السوق": "market",
    "💧 السيولة": "liquidity",
    "/liquidity": "liquidity",
    "✦ أفضل الفرص": "opportunities",
    "/opportunities": "opportunities",
    "◉ أسواق التنبؤ": "predictions",
    "/predictions": "predictions",
    "⇄ قارن التقارير": "compare",
    "/compare": "compare",
}


class IntelligenceError(Exception):
    pass


def split_report(text: str, limit: int = 3800) -> list[str]:
    """Keep every character and fit each Telegram message in its UTF-16 limit."""
    out, current, units = [], [], 0
    for line in text.splitlines(keepends=True):
        line_units = len(line.encode("utf-16-le")) // 2
        if current and units + line_units > limit:
            out.append("".join(current))
            current, units = [], 0
        if line_units <= limit:
            current.append(line)
            units += line_units
            continue
        for char in line:
            char_units = 2 if ord(char) > 0xFFFF else 1
            if units + char_units > limit:
                out.append("".join(current))
                current, units = [], 0
            current.append(char)
            units += char_units
    if current:
        out.append("".join(current))
    return out


class IntelligenceClient:
    def __init__(self, base_url: str, secret: str, *, transport: httpx.AsyncBaseTransport | None = None):
        url = urlsplit(base_url)
        if (
            not url.hostname or url.username or url.password or url.query or url.fragment
            or (url.scheme != "https" and not (url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1", "::1"}))
            or len(secret) < 32
        ):
            raise IntelligenceError("اضبط MARKET_ENGINE_URL وMARKET_BOT_SHARED_SECRET في إعدادات البوت.")
        self.base_url = base_url.rstrip("/")
        self.secret = secret
        self.transport = transport

    @classmethod
    def from_env(cls) -> IntelligenceClient:
        return cls(os.getenv("MARKET_ENGINE_URL", ""), os.getenv("MARKET_BOT_SHARED_SECRET", ""))

    async def request(self, method: str, path: str, **kwargs) -> httpx.Response:
        try:
            async with httpx.AsyncClient(
                base_url=self.base_url, timeout=httpx.Timeout(375, connect=12),
                follow_redirects=False, transport=self.transport,
            ) as client:
                response = await client.request(method, path, headers={"Authorization": f"Bearer {self.secret}"}, **kwargs)
            if response.is_success:
                return response
            try:
                body = response.json()
            except ValueError:
                body = {}
            error = body.get("error") if isinstance(body, dict) else None
            raise IntelligenceError(error if isinstance(error, str) else "تعذر تنفيذ الطلب لدى محرك الموقع.")
        except httpx.RequestError:
            raise IntelligenceError("تعذر الاتصال بمحرك الموقع. حاول مجدداً.") from None

    async def generate(self, kind: str, query: str, sharia: bool, request_id: str) -> tuple[str, str]:
        data = {"kind": kind, "shariaOnly": sharia, "requestId": request_id}
        if query:
            data["query"] = query
        response = await self.request("POST", "/api/intelligence", json=data)
        try:
            body = response.json()
            report_id, text = body["info"]["id"], body["text"]
        except (ValueError, TypeError, KeyError):
            raise IntelligenceError("جاء رد غير صالح من محرك الموقع.") from None
        if not isinstance(report_id, str) or not REPORT_ID.fullmatch(report_id) or not isinstance(text, str) or not text.strip():
            raise IntelligenceError("جاء رد غير صالح من محرك الموقع.")
        return report_id, text

    async def pdf(self, report_id: str) -> bytes:
        response = await self.request("GET", f"/api/intelligence/{report_id}/pdf")
        if not response.headers.get("content-type", "").startswith("application/pdf") or not response.content.startswith(b"%PDF-"):
            raise IntelligenceError("تعذر التحقق من ملف PDF.")
        return response.content

    async def compare(self, sharia: bool, selector: str) -> str:
        if selector:
            parts = selector.split()
            if len(parts) != 2 or not all(REPORT_ID.fullmatch(p) for p in parts):
                raise IntelligenceError("الصيغة: /compare معرّف_التقرير_الأول معرّف_التقرير_الثاني")
            params = {"a": parts[0], "b": parts[1]}
        else:
            params = {"kind": "market", "sharia": str(sharia).lower()}
        try:
            response = await self.request("GET", "/api/intelligence/compare", params=params)
            text = response.json()["text"]
            if isinstance(text, str) and text.strip():
                return text
        except (ValueError, TypeError, KeyError):
            pass
        raise IntelligenceError("تعذر قراءة المقارنة.")


async def respond_with_analysis(event, client: IntelligenceClient, kind: str, query: str, sharia: bool) -> None:
    if kind == "asset" and not ASSET_QUERY.fullmatch(query):
        await event.respond("أرسل /coin BTC أو «حلل عملة bitcoin». استخدم المعرّف عند تشابه الرموز.", parse_mode=None)
        return
    if kind == "compare":
        for part in split_report(await client.compare(sharia, query)):
            await event.respond(part, parse_mode=None, link_preview=False)
        return

    request_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"cryptoscope:{event.chat_id}:{event.id}:{kind}"))
    status = await event.respond("أجلب البيانات وأحفظ التقرير في أرشيف الموقع. قد يستغرق مسح السوق دقائق.", parse_mode=None)
    try:
        report_id, text = await client.generate(kind, query, sharia, request_id)
    except IntelligenceError as error:
        await status.edit(str(error), parse_mode=None)
        return
    archive_url = f"{client.base_url}/intelligence?id={report_id}"
    await status.edit(f"حُفظ التقرير في الأرشيف.\n{archive_url}", parse_mode=None, link_preview=False)
    for part in split_report(text):
        await event.respond(part, parse_mode=None, link_preview=False)
    try:
        data = await client.pdf(report_id)
        document = io.BytesIO(data)
        document.name = f"cryptoscope-{report_id}.pdf"
        await event.respond("نسخة التقرير بصيغة PDF", file=document, force_document=True, parse_mode=None)
    except IntelligenceError as error:
        await event.respond(f"{error}\n{archive_url}", parse_mode=None, link_preview=False)
    except Exception:
        LOG.warning("The archived intelligence PDF could not be sent to Telegram.")
        await event.respond(f"تعذر رفع PDF إلى تيليجرام. يمكنك تنزيله من الأرشيف.\n{archive_url}", parse_mode=None, link_preview=False)
