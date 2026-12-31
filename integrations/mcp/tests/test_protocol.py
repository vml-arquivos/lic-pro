import asyncio
import json
import sys
import unittest
from pathlib import Path

import httpx
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import create_server

TOKEN = "lcmcp1.fixture-token"


def fixture(request):
    assert request.url == "https://api.example.test/integracoes/mcp/consulta"
    assert request.headers["authorization"] == "Bearer " + TOKEN
    payload = json.loads(request.content)
    if payload["arguments"].get("pagina") == 2:
        return httpx.Response(403, json={"error": TOKEN})
    return httpx.Response(200, json={"tool": payload["tool"], "arguments": payload["arguments"]})


class ProtocolTest(unittest.IsolatedAsyncioTestCase):
    async def test_real_stdio_session(self):
        params = StdioServerParameters(command=sys.executable, args=[__file__, "--fixture"])
        async with stdio_client(params) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                tools = (await session.list_tools()).tools
                self.assertEqual({t.name for t in tools}, {"consultar_carteira", "consultar_estrategia", "consultar_prioridades"})
                self.assertTrue(all(t.annotations.readOnlyHint and not t.annotations.destructiveHint for t in tools))
                for name, arguments in [("consultar_carteira", {}), ("consultar_estrategia", {"dimensao": "uf"}), ("consultar_prioridades", {})]:
                    result = await session.call_tool(name, arguments)
                    self.assertFalse(result.isError, str(result))
                    self.assertIn(name, str(result))
                error = await session.call_tool("consultar_carteira", {"pagina": 2})
                self.assertTrue(error.isError)
                self.assertNotIn(TOKEN, str(error))
                self.assertTrue((await session.call_tool("consultar_carteira", {"pagina": 0})).isError)

    def test_invalid_origin(self):
        for url in ("http://example.test", "https://user@example.test", "https://example.test/path"):
            with self.assertRaises(ValueError):
                create_server(url, TOKEN)


if __name__ == "__main__":
    if "--fixture" in sys.argv:
        create_server("https://api.example.test", TOKEN, transport=httpx.MockTransport(fixture)).run(transport="stdio")
    else:
        unittest.main()
