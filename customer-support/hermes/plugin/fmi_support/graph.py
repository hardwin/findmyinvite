"""LangGraph owns the WhatsApp chat. Hermes only hosts admission and delivery."""
import sys
from pathlib import Path
from typing import TypedDict

_DEPS = Path(__file__).resolve().parents[1] / '.deps'
if _DEPS.is_dir() and str(_DEPS) not in sys.path:
    sys.path.insert(0, str(_DEPS))

from langgraph.graph import END, START, StateGraph

from .policy import FALLBACK
from .storage import StorageUnavailable
from .voice import PAYMENT_URL, display_name, name_next, name_only


class DeskState(TypedDict):
    home: str
    text: str
    history: list
    gender: str | None
    brief: dict
    draft: str
    review: dict
    reply: str


def _home(state):
    return state['home']


def node_gender(state: DeskState):
    from .skill import classify_gender
    return {'gender': classify_gender(_home(state), display_name(state['text']))}


def node_listen(state: DeskState):
    from .desk import listen
    brief = listen(_home(state), state['text'], state['history'])
    if name_only(state['text']) and brief.get('intent') == 'other':
        brief['intent'] = 'name'
    return {'brief': brief}


def node_sales(state: DeskState):
    from .desk import sales
    return {'draft': sales(_home(state), state['text'], state['history'],
                           state.get('brief') or {}, state.get('gender'))}


def node_review(state: DeskState):
    from .desk import review
    return {'review': review(_home(state), state.get('draft') or '',
                             state['text'], state['history'])}


def node_rewrite(state: DeskState):
    from .desk import sales
    notes = str((state.get('review') or {}).get('notes') or 'fix the draft')
    return {'draft': sales(_home(state), state['text'], state['history'],
                           state.get('brief') or {}, state.get('gender'), notes)}


def node_finish(state: DeskState):
    from .desk import sanitize
    from .layers import remember
    reply = sanitize(state.get('draft') or '', state['text'], state['history'])
    if name_only(state['text']) and (not reply or 'full custom' in reply.casefold() or PAYMENT_URL in reply):
        reply = name_next(state['text'], state.get('gender'))
    if not reply:
        reply = FALLBACK
    remember(_home(state), {
        'tool': 'gender' if name_only(state['text']) else 'desk',
        'result': state.get('gender') if name_only(state['text']) else (state.get('brief') or {}).get('intent'),
        'quality': 'rewritten' if (state.get('review') or {}).get('ok') is False else 'passed',
        'executed': False,
        'intent': (state.get('brief') or {}).get('intent'),
    })
    if not reply:
        raise StorageUnavailable('empty_model_reply')
    return {'reply': reply}


def after_start(state: DeskState):
    return 'gender' if name_only(state.get('text') or '') else 'listen'


def after_review(state: DeskState):
    return 'rewrite' if (state.get('review') or {}).get('ok') is False else 'finish'


def build_graph():
    graph = StateGraph(DeskState)
    graph.add_node('gender', node_gender)
    graph.add_node('listen', node_listen)
    graph.add_node('sales', node_sales)
    graph.add_node('review', node_review)
    graph.add_node('rewrite', node_rewrite)
    graph.add_node('finish', node_finish)
    graph.add_conditional_edges(START, after_start, {'gender': 'gender', 'listen': 'listen'})
    graph.add_edge('gender', 'listen')
    graph.add_edge('listen', 'sales')
    graph.add_edge('sales', 'review')
    graph.add_conditional_edges('review', after_review, {'rewrite': 'rewrite', 'finish': 'finish'})
    graph.add_edge('rewrite', 'finish')
    graph.add_edge('finish', END)
    return graph.compile()


APP = build_graph()


def run_desk(home, text, history=None):
    result = APP.invoke({
        'home': str(home),
        'text': text,
        'history': history or [],
        'gender': None,
        'brief': {},
        'draft': '',
        'review': {},
        'reply': '',
    })
    reply = (result or {}).get('reply') or ''
    if not reply:
        raise StorageUnavailable('empty_model_reply')
    return reply
