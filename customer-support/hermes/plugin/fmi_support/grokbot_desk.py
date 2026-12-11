"""Queue WhatsApp turns for Grok Bot. Hermes does not write the customer reply."""
import json
import time
import uuid
from pathlib import Path
from urllib.parse import unquote

from .backend import read_dotenv
from .desk import workflow_text
from .journal import Journal, utc_now
from .layers import data_layer
from .voice import display_name, name_only, strip_markup

AUTH_HEADERS = ('authorization', 'x-api-key', 'x-desk-token', 'x-mcp-authorization')


def desk_token(home):
    values = read_dotenv(Path(home) / '.env')
    return (values.get('GROKBOT_DESK_TOKEN') or '').strip()


def desk_enabled(home):
    return bool(desk_token(home))


def _clean_secret(value):
    text = unquote((value or '').strip().strip('"').strip("'"))
    while text.lower().startswith('bearer '):
        text = text[7:].strip().strip('"').strip("'")
    return unquote(text)


def auth_candidates(headers):
    seen = []
    for key in AUTH_HEADERS:
        raw = (headers.get(key) or '').strip()
        if not raw:
            continue
        for item in (raw, _clean_secret(raw)):
            if item and item not in seen:
                seen.append(item)
    return seen


def token_allowed(headers, token):
    wanted = _clean_secret(token)
    if not wanted:
        return False
    return any(_clean_secret(item) == wanted for item in auth_candidates(headers))


class GrokDesk:
    def __init__(self, home):
        self.home = Path(home)
        self.journal = Journal(home)
        with self.journal.connect() as db:
            db.execute("""create table if not exists support_grok_turns(
                turn_id text primary key, identity text not null, chat_id text not null,
                text text not null, history text not null, gender text,
                created_at text not null, claimed_at text, replied_at text)""")
            cols = [row[1] for row in db.execute('pragma table_info(support_grok_turns)')]
            if 'attachments' not in cols:
                db.execute('alter table support_grok_turns add column attachments text not null default "[]"')

    def enqueue(self, contact, chat_id, text, history, gender=None, attachments=None):
        turn_id = uuid.uuid4().hex
        with self.journal.connect() as db:
            db.execute(
                """insert into support_grok_turns
                   (turn_id,identity,chat_id,text,history,gender,created_at,attachments)
                   values(?,?,?,?,?,?,?,?)""",
                (turn_id, contact['p_identity'], str(chat_id or ''), text or '',
                 json.dumps(history or []), gender, utc_now(),
                 json.dumps(attachments or {})))
        return turn_id

    def wait(self, timeout=25):
        deadline = time.time() + max(1, timeout)
        while time.time() < deadline:
            with self.journal.connect() as db:
                db.execute('begin immediate')
                row = db.execute(
                    """select turn_id from support_grok_turns
                       where claimed_at is null and replied_at is null
                       order by created_at,rowid limit 1""").fetchone()
                if row:
                    db.execute('update support_grok_turns set claimed_at=? where turn_id=?',
                               (utc_now(), row[0]))
                    return self.packet(row[0])
            time.sleep(0.4)
        return {'waiting': True}

    def packet(self, turn_id):
        with self.journal.connect() as db:
            row = db.execute(
                """select turn_id,identity,chat_id,text,history,gender,created_at,attachments
                   from support_grok_turns where turn_id=?""", (turn_id,)).fetchone()
        if not row:
            return {}
        history = json.loads(row[4] or '[]')
        spoken = [{'role': item.get('role'), 'content': item.get('content')}
                  for item in history if item.get('role') in {'user', 'assistant'}]
        last_user = next((item['content'] for item in reversed(spoken) if item.get('role') == 'user'), '')
        last_assistant = next((item['content'] for item in reversed(spoken) if item.get('role') == 'assistant'), '')
        try:
            inbound = json.loads(row[7] or '{}')
        except ValueError:
            inbound = {}
        if not isinstance(inbound, dict):
            inbound = {'attachments': inbound}
        return {
            'turn_id': row[0],
            'identity': row[1],
            'text': row[3],
            'spoken_so_far': spoken,
            'last_customer_line': row[3] or last_user,
            'last_assistant_reply': last_assistant,
            'gender': row[5],
            'created_at': row[6],
            'attachments': inbound.get('attachments') or [],
            'links': inbound.get('links') or [],
            'emojis': inbound.get('emojis') or [],
        }

    def context(self):
        from .media import asset_help
        return ('WORKFLOW\n' + workflow_text() + '\n\nDATA\n' + data_layer()
                + '\nText change ₹999. Text change with face ₹1499. Full custom unpriced.'
                + '\nPayment is the UPI QR in Hermes. After they pick, write SEND qr'
                + ' with the pay text. Do not invent a payment URL.'
                + '\n' + asset_help(self.home)
                + '\nCustomer image, voice note, link, and emoji are in conversation_state.')

    def submit(self, turn_id, reply, video='', asset=''):
        from .voice import deliver_whatsapp_bubbles, split_bubbles
        body = strip_markup(reply or '').strip()
        if video:
            body = (body + '\n\nVIDEO ' + video.strip()).strip()
        if asset:
            body = (body + '\n\nSEND ' + asset.strip()).strip()
        if not turn_id or not body:
            return {'ok': False, 'error': 'empty'}
        with self.journal.connect() as db:
            row = db.execute(
                'select identity,chat_id,replied_at from support_grok_turns where turn_id=?',
                (turn_id,)).fetchone()
        if not row:
            return {'ok': False, 'error': 'unknown_turn'}
        if row[2]:
            return {'ok': True, 'already': True}
        from .media import public_reply
        parts = split_bubbles(body)
        if not deliver_whatsapp_bubbles(row[1], parts, home=self.home):
            return {'ok': False, 'error': 'delivery_failed'}
        body = public_reply(body)
        contact = {'p_channel': 'whatsapp', 'p_identity': row[0],
                   'p_phone_e164': None, 'p_session_id': 'grokbot'}
        binding = None
        with self.journal.connect() as db:
            found = db.execute('select payload from support_bindings').fetchall()
        for raw in found:
            payload = json.loads(raw[0])
            if payload.get('p_identity') == row[0]:
                binding = payload
                break
        self.journal.save(binding or contact, 'grokbot:' + turn_id, 'assistant', body)
        with self.journal.connect() as db:
            db.execute('update support_grok_turns set replied_at=? where turn_id=?',
                       (utc_now(), turn_id))
        return {'ok': True}

    def customer_media(self, turn_id):
        import base64
        packet = self.packet(turn_id)
        items = []
        for item in packet.get('attachments') or []:
            row = dict(item)
            path = Path(item.get('path') or '')
            if path.exists() and path.is_file() and path.stat().st_size <= 1500000:
                row['data_base64'] = base64.b64encode(path.read_bytes()).decode('ascii')
            items.append(row)
        return {
            'turn_id': turn_id,
            'attachments': items,
            'links': packet.get('links') or [],
            'emojis': packet.get('emojis') or [],
            'last_customer_line': packet.get('last_customer_line') or '',
        }


def enqueue_turn(home, contact, chat_id, text, history, attachments=None):
    gender = None
    if name_only(text):
        from .skill import classify_gender
        gender = classify_gender(home, display_name(text))
    return GrokDesk(home).enqueue(contact, chat_id, text, history, gender, attachments)
