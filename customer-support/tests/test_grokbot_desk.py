import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'hermes/plugin'))
from fmi_support.grokbot_desk import GrokDesk,desk_enabled,token_allowed
from fmi_support.sales_runtime import respond


class Store:
    def record(self,payload):pass
    def recent_messages(self,identity):return []
    def record_message(self,payload):pass


class GrokDeskTests(unittest.TestCase):
    def test_token_allowed_accepts_bearer_raw_and_encoded(self):
        token = 'Suppi@FMI2026'
        self.assertTrue(token_allowed({'authorization': 'Bearer ' + token}, token))
        self.assertTrue(token_allowed({'authorization': token}, token))
        self.assertTrue(token_allowed({'authorization': 'Bearer Bearer ' + token}, token))
        self.assertTrue(token_allowed({'authorization': 'Bearer Suppi%40FMI2026'}, token))
        self.assertTrue(token_allowed({'x-api-key': token}, token))
        self.assertFalse(token_allowed({'authorization': 'Bearer other'}, token))
        self.assertFalse(token_allowed({}, token))

    def test_token_is_only_read_from_this_home(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertFalse(desk_enabled(tmp))
            Path(tmp,'.env').write_text('GROKBOT_DESK_TOKEN=desk-test-token\n')
            self.assertTrue(desk_enabled(tmp))

    def test_wait_returns_the_queued_turn_then_submit_saves(self):
        contact={'p_channel':'whatsapp','p_identity':'phone:+919999999999',
                 'p_phone_e164':'+919999999999','p_session_id':'s1'}
        history=[{'role':'assistant','content':'Your name please?'}]
        with tempfile.TemporaryDirectory() as tmp, patch('fmi_support.voice.deliver_whatsapp_bubbles',return_value=True):
            desk=GrokDesk(tmp)
            turn=desk.enqueue(contact,'chat-1','Ravi',history)
            packet=desk.wait(2)
            self.assertEqual(packet['turn_id'],turn)
            self.assertEqual(packet['last_customer_line'],'Ravi')
            self.assertEqual(packet['last_assistant_reply'],'Your name please?')
            self.assertIn('name',desk.context().casefold())
            self.assertTrue(desk.submit(turn,'Ravi — who is the video for?')['ok'])
            self.assertTrue(desk.submit(turn,'again')['already'])

    def test_respond_queues_instead_of_talking_when_desk_is_on(self):
        source={'chat_type':'dm','user_id':'919999999999','chat_id':'chat-1'}
        with tempfile.TemporaryDirectory() as tmp, patch('fmi_support.skill.talk') as talk, patch('fmi_support.skill.classify_gender',return_value='boy'):
            Path(tmp,'.env').write_text('GROKBOT_DESK_TOKEN=desk-test-token\n')
            reply=respond(tmp,source,'sess','mid-1','Ravi',store=Store(),chat_id='chat-1')
            self.assertIsNone(reply)
            talk.assert_not_called()
            packet=GrokDesk(tmp).wait(2)
            self.assertEqual(packet['text'],'Ravi')
