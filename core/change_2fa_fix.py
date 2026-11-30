"""
change_2fa_fix.py -- patches login_service._detect_flow so accounts that land
on /email-verification use the password flow instead of failing.
"""
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import login_service as _ls


def _patched_detect_flow(landing: str):
    if '/log-in/password' in landing:
        return 'password'
    if '/email-verification' in landing:
        return 'password'
    return None


_ls._detect_flow = _patched_detect_flow

import change_2fa as _c

_c._cli()
