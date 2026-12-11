"""Public MCP desk for Grok Bot. Bind localhost only; tunnel provides HTTPS."""
import json
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'hermes/plugin'))

from mcp.server.mcpserver import MCPServer
from mcp.server.transport_security import TransportSecuritySettings
import uvicorn

from fmi_support.grokbot_desk import GrokDesk, auth_candidates, desk_token, token_allowed

HOME = Path(os.environ.get('HERMES_HOME', str(Path.home() / '.hermes'))).expanduser()
PORT = int(os.environ.get('GROKBOT_MCP_PORT', '8765'))


LOG = Path('/tmp/fmi-grokbot/auth.log')


def _log_auth(method, path, headers, allowed, status):
    names = ','.join(sorted(headers))
    presented = auth_candidates(headers)
    line = '%s %s %s headers=%s presented=%d match=%s status=%s\n' % (
        time.strftime('%H:%M:%S'), method, path, names, len(presented),
        'yes' if allowed else 'no', status)
    try:
        LOG.parent.mkdir(parents=True, exist_ok=True)
        with LOG.open('a', encoding='utf-8') as stream:
            stream.write(line)
    except OSError:
        pass


class BearerGate:
    def __init__(self, app, token):
        self.app = app
        self.token = token

    async def __call__(self, scope, receive, send):
        if scope.get('type') != 'http':
            await self.app(scope, receive, send)
            return
        headers = {key.decode(): value.decode() for key, value in scope.get('headers', [])}
        method = scope.get('method', '')
        path = scope.get('path', '')
        if method in ('GET', 'HEAD', 'OPTIONS'):
            _log_auth(method, path, headers, True, 'pass')
            await self.app(scope, receive, send)
            return
        allowed = token_allowed(headers, self.token)
        if not allowed:
            _log_auth(method, path, headers, False, '401')
            await send({'type': 'http.response.start', 'status': 401,
                        'headers': [(b'content-type', b'text/plain'),
                                    (b'www-authenticate',
                                     b'Bearer realm="fmi-whatsapp-desk"')]})
            await send({'type': 'http.response.body', 'body': b'unauthorized'})
            return
        _log_auth(method, path, headers, True, 'ok')
        await self.app(scope, receive, send)


def build():
    token = desk_token(HOME)
    if not token:
        raise SystemExit('GROKBOT_DESK_TOKEN missing in ~/.hermes/.env')
    desk = GrokDesk(HOME)
    server = MCPServer('fmi-whatsapp-desk',
                       instructions='FMI WhatsApp desk. Wait, read context and state, submit the reply.')

    @server.tool()
    def desk_context() -> str:
        """Standing workflow, shop, prices, and Hermes SEND file names."""
        return desk.context()

    @server.tool()
    def desk_assets() -> str:
        """Images, videos, and files Hermes can send on WhatsApp."""
        from fmi_support.media import list_assets
        return json.dumps(list_assets(HOME), ensure_ascii=False)

    @server.tool()
    def conversation_state(turn_id: str) -> str:
        """Spoken so far since /new, last customer line, last assistant reply."""
        return json.dumps(desk.packet(turn_id), ensure_ascii=False)

    @server.tool()
    def wait_for_turn() -> str:
        """Long-poll the next unanswered WhatsApp line."""
        return json.dumps(desk.wait(25), ensure_ascii=False)

    @server.tool()
    def submit_reply(turn_id: str, reply: str, video: str = '', asset: str = '') -> str:
        """Deliver WhatsApp bubbles. asset=qr sends the UPI QR. video is an https URL."""
        return json.dumps(desk.submit(turn_id, reply, video, asset), ensure_ascii=False)

    @server.tool()
    def customer_media(turn_id: str) -> str:
        """Image, voice note, link, and emoji the customer just sent."""
        return json.dumps(desk.customer_media(turn_id), ensure_ascii=False)

    app = server.streamable_http_app(
        stateless_http=True,
        transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
    )
    return BearerGate(app, token)


if __name__ == '__main__':
    uvicorn.run(build(), host='127.0.0.1', port=PORT, log_level='warning')
