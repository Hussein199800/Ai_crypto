import asyncio

import httpx

from bot360.intelligence import IntelligenceClient, respond_with_analysis, split_report

REPORT = "c" + "1" * 24


def test_preserves_report_across_unicode_message_chunks():
    report = ("🌐 تحليل السوق\n" * 20) + "ه" * 9200 + "\n" + "🔔" * 2200
    pieces = split_report(report)
    assert "".join(pieces) == report
    assert all(0 < len(part.encode("utf-16-le")) // 2 <= 3800 for part in pieces)


def test_shared_analysis_sends_archive_full_text_and_pdf():
    import json

    calls = []
    text = "السيولة\n" + "المصادر " * 1500

    def server(request):
        calls.append(request)
        assert request.headers.get("Authorization") == "Bearer " + "x" * 32
        if request.method == "POST":
            data = json.loads(request.content)
            assert data["kind"] == "market"
            assert data["shariaOnly"] is True
            assert "requestId" in data
            return httpx.Response(200, json={"info": {"id": REPORT}, "text": text})
        assert request.url.path == f"/api/intelligence/{REPORT}/pdf"
        return httpx.Response(200, headers={"content-type": "application/pdf"}, content=b"%PDF-1.4 test")

    class Message:
        async def edit(self, content, **kwargs):
            assert f"/intelligence?id={REPORT}" in content

    class Event:
        id = 12
        chat_id = 11

        def __init__(self):
            self.replies = []

        async def respond(self, content, **kwargs):
            self.replies.append((content, kwargs))
            return Message()

    event = Event()
    client = IntelligenceClient("https://example.com", "x" * 32, transport=httpx.MockTransport(server))
    asyncio.run(respond_with_analysis(event, client, "market", "", True))
    assert [r.method for r in calls] == ["POST", "GET"]
    assert "".join(reply[0] for reply in event.replies[1:-1]) == text
    assert event.replies[-1][1]["file"].read() == b"%PDF-1.4 test"
