import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'hermes/plugin'))
from fmi_support.media import (
    catalog_video_path, compose_line, customer_line, deliver_parts,
    ensure_asset, peel_commands, public_reply, resolve_part, stash_inbound,
)
from fmi_support.grokbot_desk import GrokDesk


class MediaTests(unittest.TestCase):
    def test_compose_keeps_link_image_voice_and_emoji(self):
        line = compose_line({
            'text': 'this one 😍 https://www.instagram.com/reel/abc/',
            'attachments': [{'kind': 'image'}, {'kind': 'voice note'}],
            'links': ['https://www.instagram.com/reel/abc/'],
            'emojis': ['😍'],
        })
        self.assertIn('[image]', line)
        self.assertIn('[voice note]', line)
        self.assertIn('[link] https://www.instagram.com/reel/abc/', line)
        self.assertIn('[emoji] 😍', line)
        self.assertIn('this one', line)

    def test_stash_and_customer_line_copy_the_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            image = Path(tmp) / 'face.jpg'
            image.write_bytes(b'jpg')
            event = SimpleNamespace(
                text='look 🔥', media_urls=[str(image)], media_types=['image/jpeg'],
                message_type='photo')
            stash_inbound(tmp, 'mid-1', event)
            line, payload = customer_line(tmp, 'mid-1', 'look 🔥')
            self.assertEqual(payload['attachments'][0]['kind'], 'image')
            self.assertTrue(Path(payload['attachments'][0]['path']).exists())
            self.assertIn('[image]', line)
            self.assertIn('[emoji] 🔥', line)

    def test_reel_url_sends_stored_video(self):
        with tempfile.TemporaryDirectory() as tmp:
            video = catalog_video_path(tmp)
            video.write_bytes(b'mp4')
            kind, path, caption = resolve_part(
                'https://www.instagram.com/reel/Dd9nJFRTWpB/', tmp)
            self.assertEqual(kind, 'video')
            self.assertEqual(path, str(video))
            self.assertIn('Christian', caption)
            sent = []
            def fake(endpoint, payload, timeout=8):
                sent.append((endpoint, payload, timeout))
                return True
            with patch('fmi_support.media.send_payload', fake):
                self.assertTrue(deliver_parts(
                    'chat-1',
                    ['https://www.instagram.com/findmyinvite.ai',
                     'https://www.instagram.com/reel/Dd9nJFRTWpB/'],
                    home=tmp))
            self.assertEqual(sent[0][1]['message'], 'https://www.instagram.com/findmyinvite.ai')
            self.assertEqual(sent[1][1]['mediaType'], 'video')
            self.assertEqual(sent[1][1]['filePath'], str(video))

    def test_send_qr_uses_stored_image_and_caption(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = ensure_asset(tmp, 'qr')
            self.assertTrue(path and path.exists())
            kind, file_path, caption = resolve_part('SEND qr scan this UPI to pay ₹999', tmp)
            self.assertEqual(kind, 'image')
            self.assertEqual(file_path, str(path))
            self.assertIn('₹999', caption)
            sent = []
            def fake(endpoint, payload, timeout=8):
                sent.append((endpoint, payload))
                return True
            with patch('fmi_support.media.send_payload', fake):
                self.assertTrue(deliver_parts('chat-1', ['SEND qr pay here'], home=tmp))
            self.assertTrue(sent[0][0].endswith('/send-media'))
            self.assertEqual(sent[0][1]['mediaType'], 'image')
            self.assertEqual(sent[0][1]['filePath'], str(path))
            clean, cmds = peel_commands('text change is ₹999\n\nSEND qr scan this UPI to pay ₹999')
            self.assertEqual(clean, 'text change is ₹999')
            self.assertTrue(cmds[0].startswith('SEND qr'))
            self.assertNotIn('SEND', public_reply('text change is ₹999\n\nSEND qr scan this'))
            sent[:] = []
            with patch('fmi_support.media.send_payload', fake):
                self.assertTrue(deliver_parts(
                    'chat-1',
                    ['text change is ₹999\nSEND qr scan this UPI to pay ₹999'],
                    home=tmp))
            messages = [row[1].get('message', '') for row in sent]
            self.assertTrue(any(row[1].get('mediaType') == 'image' for row in sent))
            self.assertFalse(any('SEND' in (msg or '') for msg in messages))

    def test_grokbot_video_line_and_inbound_packet(self):
        contact = {'p_channel': 'whatsapp', 'p_identity': 'phone:+919999999999',
                   'p_phone_e164': '+919999999999', 'p_session_id': 's1'}
        with tempfile.TemporaryDirectory() as tmp, patch(
                'fmi_support.voice.deliver_whatsapp_bubbles', return_value=True) as deliver:
            desk = GrokDesk(tmp)
            inbound = {'attachments': [{'kind': 'image', 'path': '/tmp/a.jpg'}],
                       'links': ['https://example.com/x'], 'emojis': ['😍']}
            turn = desk.enqueue(contact, 'chat-1', '[image]\n😍', [], attachments=inbound)
            packet = desk.packet(turn)
            self.assertEqual(packet['attachments'][0]['kind'], 'image')
            self.assertEqual(packet['emojis'], ['😍'])
            self.assertTrue(desk.submit(turn, 'here', video='https://cdn.example/a.mp4')['ok'])
            body = deliver.call_args[0][1]
            self.assertTrue(any('VIDEO' in part or 'cdn.example' in part for part in body))
            turn2 = desk.enqueue(contact, 'chat-1', 'pay', [])
            self.assertTrue(desk.submit(turn2, 'scan this', asset='qr')['ok'])
            body = deliver.call_args[0][1]
            self.assertTrue(any('SEND qr' in part for part in body))


if __name__ == '__main__':
    unittest.main()
