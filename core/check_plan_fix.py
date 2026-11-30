"""
check_plan_fix.py -- monkey-patches login_service._detect_flow so that accounts
landing on /email-verification use the password flow instead of failing.

OpenAI shows "Continue with Password" on that page; this wrapper takes that path.
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import login_service as _ls


def _patched_detect_flow(landing: str):
    if '/log-in/password' in landing:
        return 'password'
    # OpenAI /email-verification page has "Continue with Password" — use it.
    if '/email-verification' in landing:
        return 'password'
    return None


_ls._detect_flow = _patched_detect_flow

import check_plan as _cp

_cp._cli()
