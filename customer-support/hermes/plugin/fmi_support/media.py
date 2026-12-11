"""WhatsApp native video out, and inbound image/voice/link/emoji through to Grok Bot."""
import json
import os
import re
import shutil
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, urlopen

from .storage import NoRedirect
from .voice import URL

REEL_ID = 'Dd9nJFRTWpB'
REEL_URL = 'https://www.instagram.com/reel/Dd9nJFRTWpB/'
CATALOG_NAME = 'christian-church-wedding.mp4'
SEND_LINE = re.compile(r'^(?:SEND|IMAGE|VIDEO|FILE|ASSET)\s+([A-Za-z0-9._-]+)(?:\s+(.+))?$', re.I)
VIDEO_LINE = re.compile(r'^(?:VIDEO|video)\s+(\S+)\s*$', re.M)
VIDEO_FILE = re.compile(r'\.(?:mp4|mov|webm|m4v)(?:\?|$)', re.I)
IMAGE_FILE = re.compile(r'\.(?:jpe?g|png|gif|webp)(?:\?|$)', re.I)
AUDIO_FILE = re.compile(r'\.(?:ogg|opus|mp3|m4a|wav|aac)(?:\?|$)', re.I)
ASSETS = {
    'qr': {
        'aliases': ('qr', 'qr-code', 'payment-qr', 'upi', 'upi-qr'),
        'kind': 'image',
        'file': 'images/upi-qr.png',
        'bundled': 'upi-qr.png',
        'label': 'UPI payment QR',
    },
    'church': {
        'aliases': ('church', 'christian-church-wedding', 'reel', REEL_ID.lower()),
        'kind': 'video',
        'file': 'videos/christian-church-wedding.mp4',
        'bundled': '',
        'label': 'Christian Church Wedding',
    },
    'samples': {
        'aliases': ('samples', 'sample', 'sample-videos'),
        'kind': 'video',
        'file': 'videos/samples.mp4',
        'bundled': '',
        'label': 'sample videos',
    },
    'menu': {
        'aliases': ('menu', 'package-menu', 'packages'),
        'kind': 'image',
        'file': 'images/package-menu.png',
        'bundled': '',
        'label': 'package menu',
    },
}
EMOJI = re.compile(
    '['
    '\U0001F300-\U0001FAFF'
    '\U00002700-\U000027BF'
    '\U00002600-\U000026FF'
    '\U0001F1E6-\U0001F1FF'
    ']+'
)


def support_home(home=None):
    if home:
        return Path(home)
    return Path(os.environ.get('HERMES_HOME', str(Path.home() / '.hermes')))


def media_root(home=None):
    root = support_home(home) / 'fmi-media'
    root.mkdir(parents=True, exist_ok=True, mode=0o700)
    return root


def catalog_video_path(home=None):
    folder = media_root(home) / 'videos'
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    return folder / CATALOG_NAME


def bundled_dir():
    return Path(__file__).resolve().parent / 'assets'


def normalize_asset_name(name):
    return re.sub(r'[^a-z0-9]+', '-', (name or '').strip().lower()).strip('-')


def lookup_asset(name):
    raw = normalize_asset_name(name)
    if not raw:
        return None
    for key, spec in ASSETS.items():
        if raw == key or raw in spec['aliases']:
            return key, spec
    return None


def ensure_asset(home, key):
    spec = ASSETS[key]
    dest = media_root(home) / spec['file']
    dest.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    if not dest.exists() and spec.get('bundled'):
        source = bundled_dir() / spec['bundled']
        if source.exists():
            shutil.copy2(source, dest)
    return dest if dest.exists() else None


def list_assets(home=None):
    rows = []
    for key, spec in ASSETS.items():
        path = ensure_asset(home, key)
        rows.append({
            'name': key,
            'kind': spec['kind'],
            'label': spec['label'],
            'ready': bool(path),
            'send': 'SEND ' + key,
        })
    return rows


def asset_help(home=None):
    lines = ['Hermes gateway: SEND lines are commands. The customer never sees them.']
    ready = [row for row in list_assets(home) if row['ready']]
    if not ready:
        lines.append('No stored files are ready.')
    for row in ready:
        lines.append(row['send'] + ' — ' + row['label'] + ' (' + row['kind'] + ')')
    lines.append('Now only qr is live. Type SEND qr on its own line.')
    lines.append('Caption: SEND qr scan this UPI to pay ₹999')
    lines.append('Or submit_reply asset=qr')
    return '\n'.join(lines)


def peel_commands(text):
    """Pull Hermes SEND lines out. Those words never go to WhatsApp as text."""
    commands = []
    kept = []
    inline = re.compile(
        r'(?i)\b(?:SEND|IMAGE|VIDEO|FILE|ASSET)\s+[A-Za-z0-9._-]+(?:\s+.+)?$')
    for line in (text or '').splitlines():
        raw = line.strip()
        if not raw:
            kept.append('')
            continue
        if SEND_LINE.match(raw):
            commands.append(raw)
            continue
        match = inline.search(raw)
        if match and SEND_LINE.match(match.group(0).strip()):
            before = raw[:match.start()].strip()
            commands.append(match.group(0).strip())
            if before:
                kept.append(before)
            continue
        kept.append(line)
    clean = re.sub(r'\n{3,}', '\n\n', '\n'.join(kept)).strip()
    return clean, commands


def public_reply(text):
    clean, commands = peel_commands(text)
    captions = []
    names = []
    for command in commands:
        match = SEND_LINE.match(command)
        if not match:
            continue
        names.append((match.group(1) or '').lower())
        if match.group(2):
            captions.append(match.group(2).strip())
    if clean:
        return clean
    if captions:
        return '\n'.join(captions)
    if 'qr' in names or 'upi' in names or 'upi-qr' in names:
        return 'scan this UPI to pay'
    return ''


def inbound_dir(home, message_id):
    folder = media_root(home) / 'inbound' / re.sub(r'[^A-Za-z0-9._-]', '_', str(message_id or 'x'))[:80]
    folder.mkdir(parents=True, exist_ok=True, mode=0o700)
    return folder


def extract_links(text):
    seen = []
    for match in URL.findall(text or ''):
        url = match.rstrip('.,)')
        if url not in seen:
            seen.append(url)
    return seen


def extract_emojis(text):
    return EMOJI.findall(text or '')


def kind_from(mime, message_type, path):
    mime = (mime or '').lower()
    kind = str(getattr(message_type, 'value', message_type) or '').lower()
    name = str(path or '').lower()
    if mime.startswith('image/') or kind in {'photo', 'image'} or IMAGE_FILE.search(name):
        return 'image'
    if mime.startswith('audio/') or kind in {'voice', 'audio'} or AUDIO_FILE.search(name):
        return 'voice note' if kind == 'voice' or 'ptt' in name else 'audio'
    if mime.startswith('video/') or kind == 'video' or VIDEO_FILE.search(name):
        return 'video'
    if kind == 'sticker':
        return 'sticker'
    return 'file'


def is_catalog_reel(text):
    raw = (text or '').strip().rstrip('.,)')
    if not raw:
        return False
    if REEL_ID.lower() in raw.lower():
        return True
    host = (urlsplit(raw).hostname or '').lower()
    return host.endswith('instagram.com') and '/reel/' in raw.lower()


def compose_line(payload):
    payload = payload or {}
    bits = []
    for item in payload.get('attachments') or []:
        bits.append('[%s]' % item.get('kind', 'file'))
    for link in payload.get('links') or []:
        if not any(link in bit for bit in bits):
            bits.append('[link] ' + link)
    emojis = payload.get('emojis') or []
    if emojis:
        bits.append('[emoji] ' + ''.join(emojis))
    text = (payload.get('text') or '').strip()
    if text:
        bits.append(text)
    return '\n'.join(bits)


def stash_inbound(home, message_id, event):
    text = (getattr(event, 'text', None) or '').strip()
    urls = list(getattr(event, 'media_urls', None) or [])
    types = list(getattr(event, 'media_types', None) or [])
    message_type = getattr(event, 'message_type', '')
    dest = inbound_dir(home, message_id)
    attachments = []
    for index, src in enumerate(urls):
        mime = types[index] if index < len(types) else ''
        kind = kind_from(mime, message_type, src)
        source = Path(str(src))
        suffix = source.suffix if source.suffix else ''
        target = dest / ('%s-%s%s' % (kind.replace(' ', '_'), index, suffix))
        path = str(src)
        if source.exists() and source.is_file():
            shutil.copy2(source, target)
            path = str(target)
        attachments.append({'kind': kind, 'path': path, 'mime': mime, 'name': source.name})
    payload = {
        'text': text,
        'attachments': attachments,
        'links': extract_links(text),
        'emojis': extract_emojis(text),
    }
    (dest / 'meta.json').write_text(json.dumps(payload, ensure_ascii=False), encoding='utf-8')
    return payload


def load_inbound(home, message_id):
    path = inbound_dir(home, message_id) / 'meta.json'
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return None


def customer_line(home, message_id, text):
    payload = load_inbound(home, message_id)
    if not payload:
        payload = {
            'text': text or '',
            'attachments': [],
            'links': extract_links(text),
            'emojis': extract_emojis(text),
        }
    elif text and not payload.get('text'):
        payload['text'] = text
        payload['links'] = list(dict.fromkeys((payload.get('links') or []) + extract_links(text)))
        payload['emojis'] = list(dict.fromkeys((payload.get('emojis') or []) + extract_emojis(text)))
    return compose_line(payload) or (text or ''), payload


def cache_remote(url, dest):
    dest = Path(dest)
    dest.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    request = Request(url, headers={'User-Agent': 'FindMyInvite-desk/1.0'})
    with urlopen(request, timeout=45) as response:
        dest.write_bytes(response.read())
    return dest


def resolve_part(part, home=None):
    text = (part or '').strip()
    if not text:
        return None
    send = SEND_LINE.match(text)
    if send:
        found = lookup_asset(send.group(1))
        if found:
            key, spec = found
            path = ensure_asset(home, key)
            if path:
                return (spec['kind'], str(path), (send.group(2) or spec['label']).strip())
        remote = send.group(1).strip()
        if remote.startswith('http'):
            text = remote
            caption = (send.group(2) or '').strip()
            dest = media_root(home) / 'outbound' / (Path(urlsplit(text).path).name or 'grokbot.bin')
            try:
                cache_remote(text, dest)
            except (OSError, ValueError):
                return ('text', text, '')
            kind = 'video' if VIDEO_FILE.search(text) else 'image' if IMAGE_FILE.search(text) else 'document'
            return (kind, str(dest), caption)
        return None
    found = lookup_asset(text)
    if found and SEND_LINE.match(text):
        key, spec = found
        path = ensure_asset(home, key)
        if path:
            return (spec['kind'], str(path), spec['label'])
    match = VIDEO_LINE.match(text)
    if match:
        text = match.group(1).strip()
    catalog = catalog_video_path(home)
    if is_catalog_reel(text) and catalog.exists():
        return ('video', str(catalog), 'Christian Church Wedding')
    local = Path(text).expanduser()
    if local.exists() and local.is_file():
        if VIDEO_FILE.search(local.name):
            return ('video', str(local), '')
        if IMAGE_FILE.search(local.name):
            return ('image', str(local), '')
        if AUDIO_FILE.search(local.name):
            return ('audio', str(local), '')
        return ('document', str(local), '')
    if text.startswith('http') and VIDEO_FILE.search(text):
        dest = media_root(home) / 'outbound' / (Path(urlsplit(text).path).name or 'grokbot.mp4')
        try:
            cache_remote(text, dest)
        except (OSError, ValueError):
            return ('text', text, '')
        return ('video', str(dest), '')
    if text.startswith('http') and IMAGE_FILE.search(text):
        dest = media_root(home) / 'outbound' / (Path(urlsplit(text).path).name or 'grokbot.jpg')
        try:
            cache_remote(text, dest)
        except (OSError, ValueError):
            return ('text', text, '')
        return ('image', str(dest), '')
    return ('text', text, '')


def send_payload(endpoint, payload, timeout=8):
    opener = build_opener(NoRedirect)
    request = Request(endpoint, data=json.dumps(payload).encode(),
                      headers={'Content-Type': 'application/json'})
    with opener.open(request, timeout=timeout) as response:
        return getattr(response, 'status', 200) < 400


def _send_resolved(endpoint, media_endpoint, chat, resolved):
    kind, value, caption = resolved
    if kind == 'text':
        if SEND_LINE.match((value or '').strip()) or re.search(r'(?i)\bSEND\s+qr\b', value or ''):
            return True
        return send_payload(endpoint, {'chatId': chat, 'message': value})
    return send_payload(media_endpoint, {
        'chatId': chat, 'filePath': value, 'mediaType': kind,
        'caption': caption or '',
    }, timeout=60)


def deliver_parts(chat, parts, endpoint='http://127.0.0.1:3000/send', pause=0.45, home=None):
    if not chat or not parts:
        return False
    texts = []
    commands = []
    for part in parts:
        clean, cmds = peel_commands(part)
        if clean:
            texts.append(clean)
        commands.extend(cmds)
    jobs = []
    for text in texts:
        resolved = resolve_part(text, home)
        if resolved and resolved[0] != 'text':
            jobs.append(resolved)
        elif not SEND_LINE.match((text or '').strip()):
            jobs.append(('text', text, ''))
    for command in commands:
        resolved = resolve_part(command, home)
        if resolved and resolved[0] != 'text':
            jobs.append(resolved)
    if not jobs:
        return False
    sent = 0
    media_endpoint = endpoint.rsplit('/', 1)[0] + '/send-media'
    import time
    for index, resolved in enumerate(jobs[:3]):
        try:
            ok = _send_resolved(endpoint, media_endpoint, chat, resolved)
        except (OSError, ValueError):
            return sent > 0
        if not ok:
            return sent > 0
        sent += 1
        if index + 1 < len(jobs[:3]):
            time.sleep(pause)
    return sent > 0
